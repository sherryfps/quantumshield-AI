import json
import re
from dataclasses import dataclass
from pathlib import Path

import joblib
import numpy as np
import torch

from app.core.config import EXPERIMENTS, MODELS
from app.ml.classical import scores as classical_scores
from app.quantum.circuit import VariationalClassifier
from app.quantum.training import scores as quantum_scores

RUN_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]{0,95}$")
ALGORITHMS = {"logistic", "forest", "svm", "vqc"}
SCHEMA_VERSION = 1


@dataclass(frozen=True)
class ArtifactStore:
    models: Path = MODELS
    experiments: Path = EXPERIMENTS

    def manifest(self, run: str) -> Path:
        if not RUN_PATTERN.fullmatch(run):
            raise ValueError("Invalid experiment ID.")
        return self.experiments / "results" / f"{run}.json"

    def preprocessor(self, run: str) -> Path:
        return self.models / "preprocessors" / f"{run}.joblib"

    def weights(self, run: str, algorithm: str) -> Path:
        if algorithm not in ALGORITHMS:
            raise ValueError("Unknown algorithm.")
        if algorithm == "vqc":
            return self.models / "quantum" / run / "vqc.pt"
        return self.models / "classical" / run / f"{algorithm}.joblib"

    def list(self) -> list[dict]:
        runs = []
        for path in (self.experiments / "results").glob("*.json"):
            try:
                value = json.loads(path.read_text(encoding="utf-8"))
                if (
                    value["schema_version"] == SCHEMA_VERSION and value["id"] == path.stem
                    and RUN_PATTERN.fullmatch(path.stem)
                ):
                    runs.append(value)
            except (KeyError, TypeError, ValueError, OSError):
                continue
        return sorted(runs, key=lambda run: run["created_at"], reverse=True)

    def ready(self, run: dict, entry: dict) -> bool:
        return self.preprocessor(run["id"]).is_file() and self.weights(run["id"], entry["algorithm"]).is_file()

    def load(self, run: dict, entry: dict):
        """Artifacts are produced by the local CLI and read only from trusted directories."""
        run_id, algorithm = run["id"], entry["algorithm"]
        weights = self.weights(run_id, algorithm)
        transformer = joblib.load(self.preprocessor(run_id))
        if algorithm == "vqc":
            # Model initialization during loading does not affect weights restored below.
            model = VariationalClassifier(run["config"]["qubits"], run["config"]["depth"])
            model.load_state_dict(torch.load(weights, map_location="cpu", weights_only=True))
            return transformer, model.eval()
        return transformer, joblib.load(weights)


def encoded_scores(model, algorithm: str, encoded) -> np.ndarray:
    return quantum_scores(model, encoded) if algorithm == "vqc" else classical_scores(model, encoded)


def label_threshold(model, algorithm: str) -> tuple[float, str]:
    if algorithm == "vqc":
        return 0.5, "Uncalibrated sigmoid score"
    if hasattr(model, "predict_proba"):
        return 0.5, "Uncalibrated attack score"
    return 0.0, "Uncalibrated decision margin"
