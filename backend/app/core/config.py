import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[3]
load_dotenv(ROOT / "backend" / ".env")
RAW = ROOT / "data" / "raw"
REPORT = ROOT / "data" / "processed" / "quality.json"
MODELS = ROOT / "models"
EXPERIMENTS = ROOT / "experiments"
ORIGINS = [
    origin.strip()
    for origin in os.getenv("QS_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if origin.strip() and "*" not in origin
]
TIMEOUT = float(os.getenv("QS_INFERENCE_TIMEOUT", "20"))
MAX_UPLOAD = 512 * 1024
MAX_BATCH = 128


def write_json(path: Path, value: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as file:
        temporary = Path(file.name)
        try:
            json.dump(value, file, indent=2, allow_nan=False)
            file.write("\n")
        except BaseException:
            file.close()
            temporary.unlink(missing_ok=True)
            raise
    try:
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)
