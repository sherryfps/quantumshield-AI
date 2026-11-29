import argparse
from datetime import datetime, timezone
from hashlib import sha256
from importlib.metadata import version
import platform
from time import perf_counter
from uuid import uuid4

import joblib
import numpy as np
import torch
from threadpoolctl import threadpool_limits

from app.core.config import REPORT, write_json
from app.ml.artifacts import SCHEMA_VERSION, ArtifactStore, encoded_scores, label_threshold
from app.ml.classical import CLASSICAL, create_model
from app.ml.dataset import DatasetError, load_dataset
from app.ml.evaluation import evaluate_model, explanation
from app.ml.metrics import binary_metrics
from app.ml.preprocessing import preprocessing, stratified_sample, train_validation_indices
from app.quantum.circuit import DEPTHS, QUBITS
from app.quantum.training import fit_quantum

PROFILES = {
    "smoke": {"train": 320, "validation": 320, "epochs": 2, "patience": 2},
    "standard": {"train": 2000, "validation": 1000, "epochs": 20, "patience": 6},
    "research": {"train": 5000, "validation": 1600, "epochs": 40, "patience": 8},
}
PACKAGES = ("numpy", "pandas", "scipy", "scikit-learn", "joblib", "torch", "pennylane")


def _hash_indices(indices):
    return sha256(np.asarray(indices, dtype="<i8").tobytes()).hexdigest()


def run_training(data, args, store: ArtifactStore) -> dict:
    profile = PROFILES[args.profile]
    train_cap = args.samples or (profile["train"] if args.track == "matched" else None)
    validation_cap = args.validation_samples or (profile["validation"] if args.track == "matched" else None)
    dimensions = args.qubits if args.track == "matched" else None
    train_pool, validation_pool = train_validation_indices(data.training, args.seed)
    train_idx = stratified_sample(train_pool, data.training.labels, train_cap, args.seed)
    validation_idx = stratified_sample(validation_pool, data.training.labels, validation_cap, args.seed)
    train_y, val_y = data.training.labels[train_idx], data.training.labels[validation_idx]
    if len(np.unique(train_y)) != 2 or len(np.unique(val_y)) != 2:
        raise DatasetError("Training and validation samples each need both classes. Increase the sample caps.")
    stamp = datetime.now(timezone.utc)
    run_id = f"{args.track}-{args.profile}-{stamp:%Y%m%d-%H%M%S}-{uuid4().hex[:8]}"
    print(f"{run_id} | training {len(train_idx):,} | validation {len(validation_idx):,}", flush=True)
    config = {
        "profile": args.profile, "seed": args.seed, "qubits": dimensions, "depth": args.depth if dimensions else None,
        "selected_feature_count": dimensions, "training_rows": len(train_idx), "validation_rows": len(validation_idx),
        "training_labels": np.bincount(train_y, minlength=2).tolist(),
        "validation_labels": np.bincount(val_y, minlength=2).tolist(),
        "training_cap": train_cap, "validation_cap": validation_cap,
        "training_index_sha256": _hash_indices(train_idx), "validation_index_sha256": _hash_indices(validation_idx),
        "batch_size": args.batch_size, "max_epochs": args.epochs or profile["epochs"],
        "patience": args.patience or profile["patience"],
        "learning_rate": args.learning_rate, "c": args.c, "trees": args.trees,
        "cpu_threads": args.threads, "validation_split": "20% of feature groups, stratified by representative label",
        "test_overlap_rows": int(data.overlap.sum()), "platform": platform.platform(),
        "python": platform.python_version(),
    }
    run = {"id": run_id, "schema_version": SCHEMA_VERSION, "created_at": stamp.isoformat(),
           "name": args.name or f"{args.track.title()} · {args.profile.title()}",
           "track": args.track, "dataset_fingerprint": data.fingerprint,
           "config": config, "versions": {name: version(name) for name in PACKAGES}, "models": []}
    torch.set_num_threads(args.threads)
    with threadpool_limits(limits=args.threads):
        transformer = preprocessing(dimensions, args.seed)
        started = perf_counter()
        train_x = transformer.fit_transform(data.training.predictors.iloc[train_idx])
        run["preprocessing_seconds"] = perf_counter() - started
        val_x = transformer.transform(data.training.predictors.iloc[validation_idx])
        config["selected_feature_count"] = train_x.shape[1]
        prep_path = store.preprocessor(run_id)
        prep_path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(transformer, prep_path, compress=3)
        for algorithm in dict.fromkeys(args.models):
            print(f"Fitting {algorithm} ...", flush=True)
            started = perf_counter()
            diagnostics = {}
            if algorithm == "vqc":
                model, diagnostics = fit_quantum(
                    args.qubits, args.depth, train_x, train_y, val_x, val_y, seed=args.seed,
                    epochs=config["max_epochs"], batch_size=args.batch_size, patience=config["patience"],
                    learning_rate=args.learning_rate,
                )
            else:
                model = create_model(algorithm, args.track, args.seed, args.c, args.trees, args.threads).fit(train_x, train_y)
            elapsed = perf_counter() - started
            threshold, score_kind = label_threshold(model, algorithm)
            entry = {
                "id": f"{run_id}:{algorithm}", "algorithm": algorithm,
                "name": "Variational Quantum Classifier" if algorithm == "vqc" else CLASSICAL[algorithm],
                "threshold": threshold, "score_kind": score_kind, "training_seconds": elapsed,
                "configuration": {"qubits": dimensions, "depth": args.depth, "optimizer": "Adam",
                                  "loss": "Weighted BCEWithLogitsLoss", "simulator": "default.qubit"}
                if algorithm == "vqc" else model.get_params(deep=False),
                "validation": binary_metrics(val_y, encoded_scores(model, algorithm, val_x), threshold),
                **diagnostics,
            }
            if algorithm != "vqc":
                entry["importance"] = explanation(model, transformer, val_x, val_y, dimensions, args.seed)
            path = store.weights(run_id, algorithm)
            path.parent.mkdir(parents=True, exist_ok=True)
            if algorithm == "vqc":
                torch.save(model.state_dict(), path)
            else:
                joblib.dump(model, path, compress=3)
            run["models"].append(entry)
        if not args.validation_only:
            test_x = transformer.transform(data.testing.predictors)
            for entry in run["models"]:
                _, restored = store.load(run, entry)
                entry.update(evaluate_model(data, transformer, restored, entry, test_x))
                print(f"  {entry['algorithm']} official test F1 {entry['test']['f1']:.4f}", flush=True)
    write_json(store.manifest(run_id), run)
    print(f"Completed {run_id}", flush=True)
    return run


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Train and evaluate local UNSW-NB15 experiments.")
    parser.add_argument("--name")
    parser.add_argument("--track", choices=("matched", "full"), default="matched")
    parser.add_argument("--profile", choices=PROFILES, default="standard")
    parser.add_argument("--models", nargs="+", choices=(*CLASSICAL, "vqc"))
    parser.add_argument("--qubits", type=int, choices=QUBITS, default=4)
    parser.add_argument("--depth", type=int, choices=DEPTHS, default=2)
    parser.add_argument("--seed", type=int, default=42)
    for option in ("samples", "validation-samples", "epochs", "patience"):
        parser.add_argument(f"--{option}", type=int)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--trees", type=int, default=100)
    parser.add_argument("--c", type=float, default=1.0)
    parser.add_argument("--learning-rate", type=float, default=0.02)
    parser.add_argument("--validation-only", action="store_true")
    args = parser.parse_args(argv)
    args.models = args.models or ([*CLASSICAL, "vqc"] if args.track == "matched" else list(CLASSICAL))
    if args.track == "full" and "vqc" in args.models:
        parser.error("The VQC requires the matched track.")
    for name in ("samples", "validation_samples", "epochs", "patience", "batch_size", "threads", "trees"):
        value = getattr(args, name)
        if value is not None and value < (10 if name in {"samples", "validation_samples"} else 1):
            parser.error(f"Invalid --{name.replace('_', '-')} value.")
    if (not 0 <= args.seed < 2**32 or not np.isfinite([args.c, args.learning_rate]).all()
            or min(args.c, args.learning_rate) <= 0 or args.threads > 16):
        parser.error("Check the seed, positive hyperparameters and thread count (at most 16).")
    return args


def main() -> None:
    args = parse_args()
    try:
        data = load_dataset()
        write_json(REPORT, data.report)
        run_training(data, args, ArtifactStore())
    except (DatasetError, ValueError) as error:
        raise SystemExit(str(error)) from error


if __name__ == "__main__":
    main()
