import numpy as np
from sklearn.metrics import (
    accuracy_score, auc, average_precision_score, balanced_accuracy_score, confusion_matrix,
    f1_score, precision_recall_curve, precision_score, recall_score, roc_auc_score, roc_curve,
)


def _curve(x: np.ndarray, y: np.ndarray) -> list[list[float]]:
    positions = np.linspace(0, len(x) - 1, min(len(x), 300), dtype=int)
    return np.column_stack([x[positions], y[positions]]).round(7).tolist()


def binary_metrics(labels: np.ndarray, scores: np.ndarray, threshold: float, *, curves: bool = False) -> dict:
    predicted = (scores >= threshold).astype(int)
    tn, fp, fn, tp = map(int, confusion_matrix(labels, predicted, labels=[0, 1]).ravel())
    both_classes = bool(tn + fp and fn + tp)
    precision, recall, _ = precision_recall_curve(labels, scores) if both_classes else (None, None, None)
    metrics = {
        "records": len(labels),
        "accuracy": float(accuracy_score(labels, predicted)),
        "precision": float(precision_score(labels, predicted, zero_division=0)),
        "recall": float(recall_score(labels, predicted, zero_division=0)),
        "f1": float(f1_score(labels, predicted, zero_division=0)),
        "balanced_accuracy": float(balanced_accuracy_score(labels, predicted)) if both_classes else None,
        "roc_auc": float(roc_auc_score(labels, scores)) if both_classes else None,
        "pr_auc": float(auc(recall, precision)) if both_classes else None,
        "average_precision": float(average_precision_score(labels, scores)) if both_classes else None,
        "fpr": fp / (fp + tn) if fp + tn else None,
        "fnr": fn / (fn + tp) if fn + tp else None,
        "confusion": [[tn, fp], [fn, tp]],
    }
    if curves and both_classes:
        false_positive, true_positive, _ = roc_curve(labels, scores)
        metrics.update(roc=_curve(false_positive, true_positive), pr=_curve(recall[::-1], precision[::-1]))
    return metrics
