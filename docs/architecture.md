# Architecture

```mermaid
flowchart LR
    A["Official training CSV"] --> B["Grouped validation split"]
    B --> C["Training sample and fitted transformer"]
    C --> D["Classical models or VQC"]
    B --> E["Validation scores and VQC checkpoint"]
    D --> E
    E --> F["Local model and experiment artifacts"]
    G["Official test CSV"] --> H["Evaluation and overlap sensitivity"]
    F --> H
    H --> I["Metrics and figures"]
    F --> J["FastAPI inference"]
    G --> J
    I --> J
    J --> K["React research console"]
```

The data module checks raw file headers, labels, missing and invalid values, and canonical predictor duplicates. The CLI produces a JSON quality report. The API caches the parsed local partitions and refreshes that cache when file sizes or modification times change. Replay uses original official test positions and requires the model's dataset fingerprint to match.

Each run has a unique ID and a fitted transformer in `models/preprocessors/`. Its estimators live in `models/classical/<run-id>/` or `models/quantum/<run-id>/`. The JSON manifest is published after training and evaluation finish, so an interrupted run cannot appear as completed. FastAPI selects model IDs from manifests and derives filenames from the artifact store. PyTorch checkpoints load with `weights_only=True`. Joblib artifact directories are trusted local storage.

The browser sends no training requests. Prediction uses a single bounded worker, a configurable wall-clock response deadline, maximum batch size and a global body cap. A timed-out request returns HTTP 504. Its worker slot remains occupied until the CPU operation finishes. A busy worker returns HTTP 429. The server binds to loopback in the supplied startup commands.

## API reference

Interactive request schemas appear in FastAPI Swagger and in `/openapi.json`.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/health` | Service status |
| GET | `/api/dataset/summary` | Split counts, schema, quality, correlations and fingerprint |
| GET | `/api/dataset/attacks` | Counts by recorded category per split |
| GET | `/api/features` | Numeric and categorical names and upload limits |
| GET | `/api/models` | Inference-ready model IDs and evaluation status |
| GET | `/api/experiments` | Saved configurations, diagnostics and metrics |
| GET | `/api/metrics` | Saved metrics with optional `track` and `run_id` filters |
| GET | `/api/quantum/circuit` | QNode diagram for chosen `qubits`, `depth`, or learned `model_id` |
| GET | `/api/replay/samples` | Balanced sample by `seed` and `count`, or one zero-based `index` |
| POST | `/api/predict` | `model_id` and either `features` or `replay_index` |
| POST | `/api/predict/batch` | `model_id` and 1–128 feature objects |
| POST | `/api/predict/batch/csv` | Multipart `model_id` and UTF-8 `file` |

Each explicit feature object includes exactly the 42 documented fields. Null invokes the fitted imputers and at least one field must be observed. Categorical values are normalized and unseen tokens are ignored by OneHotEncoder. Inference times measure transformation and scoring after model loading, and batch results report the mean per row. Only a replay-index request returns the known dataset labels.

Errors return a JSON `error` object with `message` and `issues`. The API returns 404 for missing checkpoints, 409 for replay fingerprint mismatches, 413 for oversized bodies or CSV batches, 422 for invalid inputs and 503 for unavailable datasets on routes that require them.
