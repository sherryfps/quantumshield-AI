# QuantumShield AI

Hybrid Quantum–Classical Network Intrusion Detection. This local capstone compares a trainable PennyLane variational quantum classifier with three classical models on the official UNSW-NB15 partitions. The dashboard supports model comparison, circuit inspection, single and batch prediction, and historical dataset replay.

## Start on Windows

Install 64-bit Python 3.12 and Node.js 22.12+ (the development machine used Node 24). In PowerShell at the project root, install dependencies and start both services with:

```powershell
.\dev.ps1 -Install
```

For subsequent runs, double-click `start-app.bat` or run `.\dev.ps1`. Open the dashboard address printed by the launcher. It prefers dashboard port 5173 and API port 8000, and picks the next available port for either service if needed. Press Ctrl+C in the launcher window to stop both processes and confirm with Y if prompted. Each launch writes its logs to a separate folder under `experiments/logs/`. Startup uses saved artifacts and does not initiate training.

### Manual installation and startup

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm.cmd --prefix frontend ci
```

Run each block in a separate PowerShell terminal from the project root:

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

```powershell
npm.cmd --prefix frontend run dev
```

Vite proxies `/api` to port 8000 by default. When starting the services manually on a different API port, set `$env:QS_API_PORT` to that port before starting Vite. To configure a different origin or timeout, copy the relevant `.env.example` to `.env` and edit it before starting the services. The FastAPI app accepts configured loopback development origins by default. Use the services on loopback for the demo.

## Dataset

Place the supplied files under `data/raw/`. Use `UNSW_NB15_training-set.csv` and `UNSW_NB15_testing-set.csv`. The optional `UNSW-NB15_features.csv` or `NUSW-NB15_features.csv` is only recorded as metadata. The app reads the local CSVs and keeps them out of the frontend bundle. [Official UNSW-NB15 dataset](https://research.unsw.edu.au/projects/unsw-nb15-dataset)

The supplied CSVs contain 175,341 training records and 82,332 test records. Models use `label` as a binary target. `attack_cat` is used for descriptive analysis, while both targets and row IDs are excluded from predictors.

## Train and evaluate

Run these commands from the `backend` directory. Use the smoke profile for a quick authentic end-to-end check or standard for the primary comparison.

```powershell
..\.venv\Scripts\python.exe -m scripts.dataset
..\.venv\Scripts\python.exe -m scripts.train --profile smoke --models vqc
..\.venv\Scripts\python.exe -m scripts.train --track matched --profile standard --name "Four-qubit matched benchmark"
..\.venv\Scripts\python.exe -m scripts.train --track full --name "Full-feature classical benchmark"
..\.venv\Scripts\python.exe -m scripts.plots
```

| Profile | Matched train cap | Validation cap | Epoch limit | Patience |
| --- | ---: | ---: | ---: | ---: |
| Smoke | 320 | 320 | 2 | 2 |
| Standard | 2,000 | 1,000 | 20 | 6 |
| Research | 5,000 | 1,600 | 40 | 8 |

The full-feature track defaults to the complete training and validation pools from within the official training partition. Use `--samples` and `--validation-samples` to cap work on a slower machine. For isolated comparisons, use `--qubits 2|4|6` and `--depth 1|2|3`. Each option takes one value. Keep all other settings the same to populate the matched validation sensitivity charts.

```powershell
..\.venv\Scripts\python.exe -m scripts.train --models vqc --qubits 6 --depth 2 --validation-only
..\.venv\Scripts\python.exe -m scripts.train --models vqc --profile research --qubits 4 --depth 3 --validation-only
..\.venv\Scripts\python.exe -m scripts.train --help
Get-ChildItem ..\experiments\results -Filter *.json
..\.venv\Scripts\python.exe -m scripts.evaluate --run matched-standard-20261118-183904-af5e8d99
..\.venv\Scripts\python.exe -m scripts.plots --run matched-standard-20261118-183904-af5e8d99
```

For a new run, use its JSON filename stem or the ID printed by training. Choose configurations and thresholds on validation before running test evaluation. Re-evaluation checks the dataset fingerprint against the saved run and reloads its fitted transformer and estimator.

The local artifacts include a data quality report, model weights, fitted preprocessing, experiment JSON, PNG figures and interactive ROC/PR HTML exports. See [measured results](docs/results.md) for the delivered checkpoints and [methodology](docs/methodology.md) for the split and duplicate analysis.

## Prediction and replay

In **Threat Detection**, select a trained model and a zero-based test row index, enter original feature values, or upload a UTF-8 CSV. CSV headers must contain the 42 predictor names exactly once. The download button supplies compatible headers and includes an official example when available. The server accepts up to 128 rows and 512 KiB per CSV. Blank inputs are imputed by the fitted pipeline. Predictions display the decision threshold and an uncalibrated score.

In **Historical Replay**, use Play, Pause, or Next record. Each displayed prediction is computed for the selected model against one authentic held-out record. The known binary label and dataset attack category appear separately.

In **Quantum Lab**, choose a trained checkpoint to inspect the learned gate angles. The untrained option supports every allowed width and depth and shows example measurement values. The Workbench records checkpoint selection, loss history, and diagnostic gradient and weight changes.

## Tests and build

From the project root:

```powershell
Push-Location backend
..\.venv\Scripts\python.exe -m pytest -q
Pop-Location
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

With both services running and an evaluated VQC available, run `npm.cmd --prefix frontend run test:live` from the project root to verify the Vite-to-FastAPI workflow against the actual local dataset and saved models. If the launcher selected a dashboard port other than 5173, set `$env:QS_FRONTEND_URL` to the printed dashboard address without its trailing slash first.

Test fixtures live in temporary test directories. Official reported results use the supplied UNSW-NB15 files.

## Project structure

```text
QuantumShield-AI/
├── start-app.bat
├── dev.ps1
├── README.md
├── .gitignore
├── data/
│   ├── raw/                      Official CSVs (local)
│   └── processed/                Generated quality.json
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── pytest.ini
│   ├── app/
│   │   ├── main.py                FastAPI factory and request guard
│   │   ├── api/routes.py          REST routes
│   │   ├── core/config.py         Paths, limits and atomic JSON writes
│   │   ├── schemas/api.py         Pydantic feature and API models
│   │   ├── services/workspace.py  Cached dataset and checkpoint inference
│   │   ├── ml/                    Dataset, preprocessing, classical models,
│   │   │                         evaluation, metrics and artifact storage
│   │   └── quantum/               PennyLane QNode and PyTorch training
│   ├── scripts/                   dataset, train, evaluate, plots
│   └── tests/                     Dataset, preprocessing, quantum and API
├── frontend/
│   ├── .env.example
│   ├── package.json / package-lock.json
│   ├── index.html
│   ├── scripts/                   Live integration check
│   ├── vite.config.ts / tsconfig.json
│   └── src/
│       ├── main.tsx / App.tsx / styles.css
│       ├── components/            Recharts, panels, forms and result cards
│       ├── pages/                 Eight routed research views
│       ├── hooks/                 Resource loading
│       ├── services/              API client
│       ├── types/                 API response types
│       ├── utils/                 Formatting and traffic validation
│       └── test/                  React Testing Library
├── models/
│   ├── classical/                Local Joblib estimators
│   ├── quantum/                  Local PyTorch state dictionaries
│   └── preprocessors/            Local Joblib pipelines
├── experiments/
│   ├── results/                  Run manifests with validation and test metrics
│   ├── plots/                    Matplotlib PNGs and Plotly HTML
│   └── logs/                     Training and service logs
└── docs/
    ├── architecture.md
    ├── methodology.md
    ├── algorithms.md
    ├── results.md
    ├── limitations.md
    ├── viva_questions.md
    ├── presentation_outline.md
    ├── demo_script.md
    ├── project_report.md
    └── development_checklist.md
```

## Faculty presentation

Use the [five-minute demo](docs/demo_script.md), [presentation outline](docs/presentation_outline.md), [viva questions](docs/viva_questions.md), and [capstone report](docs/project_report.md). The [limitations](docs/limitations.md) describe false alarms, repeated predictors, and the scope of the simulator measurements.
