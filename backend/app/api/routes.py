import asyncio
from concurrent.futures import ThreadPoolExecutor
import csv
import io
import logging
from threading import BoundedSemaphore
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from pydantic import ValidationError

from app.core.config import MAX_BATCH, MAX_UPLOAD, TIMEOUT
from app.ml.dataset import CATEGORICAL, FEATURES, NUMERIC
from app.quantum.circuit import describe_circuit
from app.schemas.api import (
    AttackSummary, BatchPrediction, BatchRequest, CircuitDescription, DatasetSummary, Experiment, FeatureSchema,
    Health, ModelID, ModelSummary, Prediction, PredictionRequest, ReplaySample, Track, TrafficFeatures,
)
from app.services.workspace import Workspace

router = APIRouter(prefix="/api")
logger = logging.getLogger(__name__)
pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="qs-inference")
slot = BoundedSemaphore(1)


def workspace(request: Request) -> Workspace:
    return request.app.state.workspace


Local = Annotated[Workspace, Depends(workspace)]


async def bounded(operation, *args):
    if not slot.acquire(blocking=False):
        raise HTTPException(429, "Inference is busy. Retry shortly.")
    try:
        future = pool.submit(operation, *args)
    except Exception:
        slot.release()
        raise
    future.add_done_callback(lambda _: slot.release())
    try:
        return await asyncio.wait_for(asyncio.shield(asyncio.wrap_future(future)), timeout=TIMEOUT)
    except TimeoutError as error:
        raise HTTPException(504, "Inference exceeded the local time limit.") from error
    except HTTPException:
        raise
    except Exception as error:
        logger.exception("Local inference failed.")
        raise HTTPException(503, "The model could not complete inference. Check local artifacts.") from error


@router.get("/health", response_model=Health)
def health():
    return {"status": "ok", "service": "quantumshield-ai", "version": "1.0.0"}


@router.get("/dataset/summary", response_model=DatasetSummary)
def dataset_summary(local: Local):
    try:
        return local.dataset().report
    except HTTPException as error:
        return {"status": "unavailable", "message": error.detail}


@router.get("/dataset/attacks", response_model=AttackSummary)
def dataset_attacks(local: Local):
    data = local.dataset()
    return {name: getattr(data, name).quality["attacks"] for name in ("training", "testing")}


@router.get("/features", response_model=FeatureSchema)
def features():
    return {"numeric": NUMERIC, "categorical": CATEGORICAL, "max_batch": MAX_BATCH, "max_upload_bytes": MAX_UPLOAD}


@router.get("/models", response_model=list[ModelSummary])
def models(local: Local):
    return local.models()


@router.get("/experiments", response_model=list[Experiment])
def experiments(local: Local):
    return local.store.list()


@router.get("/metrics", response_model=list[Experiment])
def metrics(local: Local, track: Track | None = None, run_id: str | None = Query(None, max_length=96)):
    return [
        run for run in local.store.list()
        if (track is None or run["track"] == track) and (run_id is None or run["id"] == run_id)
    ]


@router.get("/quantum/circuit", response_model=CircuitDescription)
async def quantum_circuit(
    local: Local, qubits: int = Query(4), depth: int = Query(2, ge=1, le=3), model_id: ModelID | None = None,
):
    if model_id:
        run, entry = local.find(model_id)
        if entry["algorithm"] != "vqc":
            raise HTTPException(422, "Choose a trained variational quantum classifier.")

        def trained_circuit():
            _, model = local.load(run, entry)
            return describe_circuit(run["config"]["qubits"], run["config"]["depth"], model)

        return await bounded(trained_circuit)
    if qubits not in (2, 4, 6):
        raise HTTPException(422, "Choose 2, 4 or 6 qubits.")
    return await bounded(describe_circuit, qubits, depth)


@router.get("/replay/samples", response_model=list[ReplaySample])
def replay_samples(
    local: Local, count: int = Query(12, ge=1, le=32), seed: int = Query(42, ge=0, le=2**32-1),
    index: int | None = Query(None, ge=0),
):
    return [local.replay(index)] if index is not None else local.replay_samples(count, seed)


@router.post("/predict", response_model=Prediction)
async def predict(payload: PredictionRequest, local: Local):
    records = [payload.features.model_dump()] if payload.features else []
    values = await bounded(local.predict, payload.model_id, records, payload.replay_index)
    return values[0]


@router.post("/predict/batch", response_model=BatchPrediction)
async def predict_batch(payload: BatchRequest, local: Local):
    values = await bounded(local.predict, payload.model_id, [record.model_dump() for record in payload.records])
    return {"count": len(values), "predictions": values}


def parse_csv(contents: bytes) -> list[dict]:
    try:
        reader = csv.reader(io.StringIO(contents.decode("utf-8-sig"), newline=""), strict=True)
        header = next(reader, [])
        if len(header) != len(FEATURES) or set(header) != set(FEATURES):
            raise HTTPException(422, "CSV headers must contain each predictor exactly once. Remove IDs and targets.")
        records = []
        for row_number, row in enumerate(reader, start=2):
            if len(records) >= MAX_BATCH:
                raise HTTPException(413, f"CSV exceeds {MAX_BATCH} traffic rows.")
            if len(row) != len(header):
                raise HTTPException(422, f"CSV row {row_number} has an incorrect field count.")
            try:
                fields = {key: None if not cell.strip() else cell.strip() if key in CATEGORICAL else float(cell)
                          for key, cell in zip(header, row, strict=True)}
                records.append(TrafficFeatures.model_validate(fields).model_dump())
            except (ValueError, ValidationError) as error:
                raise HTTPException(422, f"CSV row {row_number} contains an invalid feature value.") from error
        if not records:
            raise HTTPException(422, "CSV contains no traffic rows.")
        return records
    except (UnicodeError, csv.Error) as error:
        raise HTTPException(422, "Upload a valid UTF-8 CSV file.") from error


@router.post("/predict/batch/csv", response_model=BatchPrediction)
async def predict_csv(
    local: Local,
    model_id: Annotated[ModelID, Form()],
    file: Annotated[UploadFile, File()],
):
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(422, "Upload a .csv file.")
    contents = await file.read(MAX_UPLOAD + 1)
    if len(contents) > MAX_UPLOAD:
        raise HTTPException(413, "CSV exceeds the 512 KiB upload limit.")
    values = await bounded(local.predict, model_id, parse_csv(contents))
    return {"count": len(values), "predictions": values}
