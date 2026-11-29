from dataclasses import dataclass
from hashlib import file_digest, sha256
from pathlib import Path
import csv
import warnings

import numpy as np
import pandas as pd

from app.core.config import RAW

CATEGORICAL = ["proto", "service", "state"]
NUMERIC = """
dur spkts dpkts sbytes dbytes rate sttl dttl sload dload sloss dloss sinpkt dinpkt sjit
djit swin stcpb dtcpb dwin tcprtt synack ackdat smean dmean trans_depth response_body_len
ct_srv_src ct_state_ttl ct_dst_ltm ct_src_dport_ltm ct_dst_sport_ltm ct_dst_src_ltm
is_ftp_login ct_ftp_cmd ct_flw_http_mthd ct_src_ltm ct_srv_dst is_sm_ips_ports
""".split()
FEATURES = CATEGORICAL + NUMERIC
FILES = {split: f"UNSW_NB15_{split}-set.csv" for split in ("training", "testing")}
REQUIRED = set(FEATURES) | {"label"}
CORRELATION_FEATURES = ["dur", "rate", "spkts", "dpkts", "sbytes", "dbytes", "sttl", "dttl"]


class DatasetError(ValueError):
    pass


@dataclass
class Partition:
    rows: pd.DataFrame
    predictors: pd.DataFrame
    labels: np.ndarray
    signatures: np.ndarray
    quality: dict


@dataclass
class Dataset:
    training: Partition
    testing: Partition
    fingerprint: str
    overlap: np.ndarray
    report: dict


def _counts(series: pd.Series) -> dict[str, int]:
    return {str(key): int(value) for key, value in series.value_counts().items()}


def load_partition(path: Path, *, fingerprint: bool = True) -> Partition:
    try:
        with path.open(encoding="utf-8-sig", newline="") as file:
            columns = next(csv.reader(file), [])
        if len(columns) != len(set(columns)):
            raise DatasetError(f"{path.name}: duplicate column names.")
        if missing := sorted(REQUIRED.difference(columns)):
            raise DatasetError(f"{path.name}: missing columns {', '.join(missing)}.")
        with warnings.catch_warnings():
            warnings.simplefilter("error", pd.errors.ParserWarning)
            rows = pd.read_csv(path, index_col=False, on_bad_lines="error", low_memory=False)
    except (OSError, UnicodeError, csv.Error, pd.errors.ParserError, pd.errors.ParserWarning) as error:
        raise DatasetError(f"{path.name}: unable to read CSV.") from error

    source_dtypes = {key: str(value) for key, value in rows.dtypes.items()}
    labels = pd.to_numeric(rows["label"], errors="coerce")
    if rows.empty or not labels.isin([0, 1]).all() or labels.nunique() != 2:
        raise DatasetError(f"{path.name}: expected both classes and only binary labels 0 or 1.")
    rows["label"] = labels.astype(np.int8)
    predictors = pd.DataFrame(index=rows.index)
    invalid, infinite = {}, {}
    for column in CATEGORICAL:
        values = rows[column].astype("string").str.strip().str.lower().replace("", pd.NA)
        predictors[column] = values.astype(object).where(values.notna(), np.nan)
    for column in NUMERIC:
        values = pd.to_numeric(rows[column], errors="coerce").astype(np.float64)
        invalid[column] = int((rows[column].notna() & values.isna()).sum())
        infinite[column] = int(np.isinf(values).sum())
        predictors[column] = values.replace([np.inf, -np.inf], np.nan) + 0.0

    if "attack_cat" in rows:
        rows["attack_cat"] = rows["attack_cat"].astype("string").str.strip().replace("", pd.NA)
    signatures = pd.util.hash_pandas_object(predictors, index=False).to_numpy()
    groups = pd.DataFrame({"signature": signatures, "label": rows["label"]})
    numeric_summary = predictors[NUMERIC].describe().T[["count", "mean", "std", "min", "50%", "max"]]
    numeric_summary = numeric_summary.rename(columns={"50%": "median"}).round(6)
    correlations = predictors[CORRELATION_FEATURES].corr().round(4)
    quality = {
        "file": path.name,
        "records": len(rows),
        "columns": columns,
        "dtypes": source_dtypes,
        "missing": {key: int(value) for key, value in rows.isna().sum().items()},
        "invalid_numeric": invalid,
        "infinite_numeric": infinite,
        "labels": _counts(rows["label"]),
        "attacks": _counts(rows["attack_cat"]) if "attack_cat" in rows else {},
        "feature_duplicates": int(pd.Series(signatures).duplicated().sum()),
        "conflicting_label_groups": int(groups.groupby("signature")["label"].nunique().gt(1).sum()),
        "numeric_summary": numeric_summary.astype(object).where(numeric_summary.notna(), None).to_dict("index"),
        "correlations": correlations.astype(object).where(correlations.notna(), None).to_dict("index"),
    }
    if fingerprint:
        with path.open("rb") as file:
            quality["sha256"] = file_digest(file, "sha256").hexdigest()
    return Partition(rows, predictors, rows["label"].to_numpy(), signatures, quality)


def load_dataset(raw: Path = RAW) -> Dataset:
    absent = [filename for filename in FILES.values() if not (raw / filename).is_file()]
    if absent:
        raise DatasetError(f"Place {', '.join(absent)} in data/raw/.")
    training, testing = [load_partition(raw / filename) for filename in FILES.values()]
    fingerprint = sha256((training.quality["sha256"] + testing.quality["sha256"]).encode()).hexdigest()
    overlap = np.isin(testing.signatures, np.unique(training.signatures))
    report = {
        "status": "ready",
        "fingerprint": fingerprint,
        "total_records": len(training.rows) + len(testing.rows),
        "predictors": len(FEATURES),
        "ignored_columns": sorted(
            (set(training.rows.columns) | set(testing.rows.columns)).difference(FEATURES)
        ),
        "feature_description": next(
            (name for name in ("UNSW-NB15_features.csv", "NUSW-NB15_features.csv") if (raw / name).is_file()),
            None,
        ),
        "training": training.quality,
        "testing": testing.quality,
        "test_overlap_rows": int(overlap.sum()),
        "overlap_method": "Canonical predictor signatures exclude targets and identifiers.",
    }
    return Dataset(training, testing, fingerprint, overlap, report)


def replay_record(data: Partition, index: int) -> dict:
    features = data.predictors.iloc[index].to_dict()
    category = data.rows.iloc[index].get("attack_cat")
    return {
        "index": index,
        "features": {key: value if pd.notna(value) else None for key, value in features.items()},
        "label": int(data.labels[index]),
        "category": str(category) if pd.notna(category) else None,
    }
