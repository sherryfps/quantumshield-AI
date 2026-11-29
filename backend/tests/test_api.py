from io import StringIO
import csv

import pytest
from fastapi.testclient import TestClient

from app.core.config import MAX_UPLOAD
from app.main import create_app
from app.services.workspace import Workspace


@pytest.fixture
def client(dataset_dir, trained_run):
    store, _ = trained_run
    with TestClient(create_app(Workspace(dataset_dir, store))) as client:
        yield client


def test_dataset_and_experiment_endpoints(client, trained_run):
    _, run = trained_run
    health = client.get("/api/health").json()
    assert health["status"] == "ok"
    assert health["service"] == "quantumshield-ai"
    assert client.get("/api/dataset/summary").json()["total_records"] == 160
    assert client.get("/api/dataset/attacks").json()["testing"]["Normal"] == 20
    assert len(client.get("/api/models").json()) == 4
    assert client.get("/api/experiments").json()[0]["id"] == run["id"]
    assert client.get("/api/metrics?track=full").json() == []
    circuit = client.get("/api/quantum/circuit", params={"model_id": run["id"] + ":vqc"})
    assert circuit.status_code == 200
    assert circuit.json()["trained"]
    assert client.get("/api/quantum/circuit?qubits=3").status_code == 422


def test_predictions_replay_manual_and_batch(client, trained_run):
    _, run = trained_run
    model_id = run["id"] + ":vqc"
    sample = client.get("/api/replay/samples?index=1").json()[0]
    replay = client.post("/api/predict", json={"model_id": model_id, "replay_index": sample["index"]})
    assert replay.status_code == 200, replay.text
    result = replay.json()
    assert result["ground_truth"] == sample["label"]
    assert result["score_kind"] == "Uncalibrated sigmoid score"
    manual = client.post("/api/predict", json={"model_id": model_id, "features": sample["features"]}).json()
    assert manual["ground_truth"] is None
    assert manual["score"] == pytest.approx(result["score"])
    batch = client.post("/api/predict/batch", json={"model_id": model_id, "records": [sample["features"]] * 2}).json()
    assert batch["count"] == 2
    assert batch["predictions"][0]["score"] == pytest.approx(result["score"])
    assert batch["predictions"][0]["timing_scope"] == "batch average"


def test_csv_validation_and_size(client, trained_run):
    _, run = trained_run
    form = {"model_id": run["id"] + ":forest"}
    example = client.get("/api/replay/samples?index=0").json()[0]["features"]
    body = StringIO()
    writer = csv.DictWriter(body, fieldnames=example.keys())
    writer.writeheader()
    writer.writerows([example, example])
    valid = client.post("/api/predict/batch/csv", data=form, files={"file": ("sample.csv", body.getvalue(), "text/csv")})
    assert valid.status_code == 200, valid.text
    assert valid.json()["count"] == 2
    invalid = client.post("/api/predict/batch/csv", data=form, files={"file": ("sample.csv", "label\n1", "text/csv")})
    assert invalid.status_code == 422
    large = client.post("/api/predict/batch/csv", data=form, files={"file": ("sample.csv", b"x" * (MAX_UPLOAD + 1), "text/csv")})
    assert large.status_code == 413
    assert client.post("/api/predict/batch", content=b"x" * (MAX_UPLOAD + 20000)).status_code == 413


def test_missing_artifacts_and_wrong_payloads(client, tmp_path):
    missing = client.post("/api/predict", json={"model_id": "missing:vqc", "replay_index": 0})
    assert missing.status_code == 404
    assert "Train" in missing.json()["error"]["message"].title()
    sample = client.get("/api/replay/samples?index=0").json()[0]["features"]
    extra = client.post("/api/predict", json={"model_id": "missing:vqc", "features": {**sample, "label": 1}})
    assert extra.status_code == 422
    assert any(issue["field"].endswith(".label") for issue in extra.json()["error"]["issues"])
    both = client.post("/api/predict", json={"model_id": "missing:vqc", "features": sample, "replay_index": 0})
    assert both.status_code == 422
    assert client.get("/api/replay/samples?index=9999").status_code == 404
    with TestClient(create_app(Workspace(tmp_path))) as without_data:
        assert without_data.get("/api/dataset/summary").json()["status"] == "unavailable"
        assert without_data.get("/api/replay/samples").status_code == 503
