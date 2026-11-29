import argparse

import torch
from threadpoolctl import threadpool_limits

from app.core.config import write_json
from app.ml.artifacts import ArtifactStore
from app.ml.dataset import DatasetError, load_dataset
from app.ml.evaluation import evaluate_model


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate an existing local checkpoint on the official test partition.")
    parser.add_argument("--run", required=True, help="Experiment ID from experiments/results.")
    args = parser.parse_args()
    store = ArtifactStore()
    run = next((entry for entry in store.list() if entry["id"] == args.run), None)
    if run is None:
        parser.error("Experiment ID was not found.")
    try:
        data = load_dataset()
        if data.fingerprint != run["dataset_fingerprint"]:
            raise DatasetError("Dataset fingerprint differs from the training experiment.")
        threads = run["config"]["cpu_threads"]
        torch.set_num_threads(threads)
        with threadpool_limits(limits=threads):
            for entry in run["models"]:
                if not store.ready(run, entry):
                    raise ValueError(f"Missing artifacts for {entry['algorithm']}.")
                transformer, model = store.load(run, entry)
                entry.update(evaluate_model(data, transformer, model, entry))
                print(f"{entry['name']}: official test F1 {entry['test']['f1']:.4f}")
        write_json(store.manifest(run["id"]), run)
    except (DatasetError, ValueError) as error:
        raise SystemExit(str(error)) from error


if __name__ == "__main__":
    main()
