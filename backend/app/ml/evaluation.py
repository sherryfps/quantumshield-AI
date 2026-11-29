from time import perf_counter

import numpy as np
import pandas as pd
from sklearn.inspection import permutation_importance

from app.ml.artifacts import encoded_scores
from app.ml.dataset import Dataset
from app.ml.metrics import binary_metrics


def explanation(model, transformer, encoded, labels, dimensions, seed):
    if dimensions is not None:
        rng = np.random.default_rng(seed)
        rows = rng.choice(len(labels), size=min(512, len(labels)), replace=False)
        result = permutation_importance(
            model, encoded[rows], labels[rows], scoring="f1", n_repeats=3, random_state=seed
        )
        return {
            "method": "Validation permutation importance (F1 drop)",
            "space": "TruncatedSVD components",
            "records": len(rows),
            "values": [{"feature": f"Component {idx+1}", "importance": float(importance)}
                       for idx, importance in enumerate(result.importances_mean)],
        }
    if hasattr(model, "feature_importances_"):
        values = model.feature_importances_
        method = "Mean decrease in impurity"
    else:
        values = np.abs(model.coef_[0])
        method = "Absolute linear coefficient"
    names = transformer.named_steps["encode"].get_feature_names_out()
    order = np.argsort(values)[-16:][::-1]
    return {"method": method, "space": "Encoded predictors",
            "values": [{"feature": names[index].split("__", 1)[-1], "importance": float(values[index])}
                       for index in order]}


def evaluate_model(data: Dataset, transformer, model, entry: dict, encoded=None) -> dict:
    testing = data.testing
    algorithm, threshold = entry["algorithm"], entry["threshold"]
    if encoded is None:
        encoded = transformer.transform(testing.predictors)
    started = perf_counter()
    values = encoded_scores(model, algorithm, encoded)
    batch_seconds = perf_counter() - started
    metrics = binary_metrics(testing.labels, values, threshold, curves=True)
    unique = ~data.overlap
    independent = binary_metrics(testing.labels[unique], values[unique], threshold) if unique.any() else None

    errors = None
    if "attack_cat" in testing.rows:
        errors = []
        category = testing.rows["attack_cat"].fillna("Unknown")
        incorrect = (values >= threshold) != testing.labels
        for key, indices in category.groupby(category).groups.items():
            errors.append({"category": str(key), "total": len(indices), "errors": int(incorrect[indices].sum())})
    sample = np.linspace(0, len(testing.labels) - 1, min(len(testing.labels), 15), dtype=int)
    encoded_scores(model, algorithm, transformer.transform(testing.predictors.iloc[[sample[0]]]))
    timings = []
    for index in sample:
        start = perf_counter()
        encoded_scores(model, algorithm, transformer.transform(testing.predictors.iloc[[index]]))
        timings.append((perf_counter() - start) * 1000)
    return {
        "test": metrics, "test_without_training_duplicates": independent,
        "errors_by_category": errors,
        "inference_ms": float(np.median(timings)),
        "inference_p95_ms": float(np.percentile(timings, 95)),
        "batch_score_ms_per_record": batch_seconds * 1000 / len(testing.labels),
    }
