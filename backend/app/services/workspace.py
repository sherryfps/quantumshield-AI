from functools import lru_cache
from pathlib import Path
from threading import Lock
from time import perf_counter

import numpy as np
import pandas as pd
from fastapi import HTTPException

from app.core.config import RAW
from app.ml.artifacts import ArtifactStore, encoded_scores
from app.ml.dataset import CATEGORICAL, FEATURES, FILES, DatasetError, load_dataset, replay_record


class Workspace:
    def __init__(self, raw: Path = RAW, store: ArtifactStore | None = None):
        self.raw = raw
        self.store = store or ArtifactStore()
        self._dataset_state = None
        self._dataset_lock = Lock()
        self._load_model = lru_cache(maxsize=8)(self._read_model)

    def dataset(self):
        try:
            files = [self.raw / name for name in FILES.values()]
            if absent := [path.name for path in files if not path.is_file()]:
                raise DatasetError(f"Place {', '.join(absent)} in data/raw/.")
            revision = tuple((stat.st_size, stat.st_mtime_ns) for stat in (path.stat() for path in files))
            with self._dataset_lock:
                if self._dataset_state is None or self._dataset_state[0] != revision:
                    self._dataset_state = revision, load_dataset(self.raw)
                return self._dataset_state[1]
        except (DatasetError, OSError) as error:
            message = str(error) if isinstance(error, DatasetError) else "The dataset files could not be read."
            raise HTTPException(503, message) from error

    def models(self):
        return [
            {**entry, "run_id": run["id"], "track": run["track"], "evaluated": bool(entry.get("test"))}
            for run in self.store.list() for entry in run["models"] if self.store.ready(run, entry)
        ]

    def find(self, model_id: str):
        for run in self.store.list():
            for entry in run["models"]:
                if entry["id"] == model_id and self.store.ready(run, entry):
                    return run, entry
        raise HTTPException(404, "Trained model is unavailable. Run a local training command first.")

    def _read_model(self, run_id, algorithm, revision):
        run, entry = self.find(f"{run_id}:{algorithm}")
        return self.store.load(run, entry)

    def load(self, run, entry):
        run_id, algorithm = run["id"], entry["algorithm"]
        files = [self.store.preprocessor(run_id), self.store.weights(run_id, algorithm)]
        revision = tuple(path.stat().st_mtime_ns for path in files)
        return self._load_model(run_id, algorithm, revision)

    def replay(self, index: int):
        data = self.dataset().testing
        if not 0 <= index < len(data.rows):
            raise HTTPException(404, "Test record index is outside the official test partition.")
        return replay_record(data, index)

    def replay_samples(self, count: int, seed: int):
        data = self.dataset().testing
        rng = np.random.default_rng(seed)
        groups = [np.flatnonzero(data.labels == label) for label in (0, 1)]
        selected = np.concatenate([
            rng.choice(group, min(len(group), (count + (label == 0)) // 2), replace=False)
            for label, group in enumerate(groups)
        ])
        rng.shuffle(selected)
        return [replay_record(data, int(index)) for index in selected]

    def predict(self, model_id: str, records: list[dict], replay: int | None = None) -> list[dict]:
        run, entry = self.find(model_id)
        transformer, model = self.load(run, entry)
        source = None
        if replay is not None:
            if run["dataset_fingerprint"] != self.dataset().fingerprint:
                raise HTTPException(409, "Replay requires a model trained on the current dataset fingerprint.")
            source = self.replay(replay)
            records = [source["features"]]
        start = perf_counter()
        frame = pd.DataFrame(records, columns=FEATURES).replace({None: np.nan})
        for column in CATEGORICAL:
            frame[column] = frame[column].astype("string").str.lower().astype(object).where(frame[column].notna(), np.nan)
        values = encoded_scores(model, entry["algorithm"], transformer.transform(frame))
        if not np.isfinite(values).all():
            raise RuntimeError("Inference yielded a non-finite score.")
        elapsed_ms = (perf_counter() - start) * 1000 / len(records)
        results = []
        for record, score in zip(records, values, strict=True):
            attack = bool(score >= entry["threshold"])
            results.append({
                "model_id": model_id, "algorithm": entry["name"], "track": run["track"],
                "label": int(attack), "classification": "Attack" if attack else "Normal",
                "score": float(score), "score_kind": entry["score_kind"], "threshold": entry["threshold"],
                "inference_ms": elapsed_ms, "timing_scope": "single record" if len(records) == 1 else "batch average",
                "imputed_features": [key for key, value in record.items() if value is None],
                "replay_index": replay, "ground_truth": source["label"] if source else None,
                "ground_truth_category": source["category"] if source else None,
            })
        return results
