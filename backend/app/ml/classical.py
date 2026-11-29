import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.svm import LinearSVC, SVC

CLASSICAL = {
    "logistic": "Logistic Regression",
    "forest": "Random Forest",
    "svm": "Support Vector Machine",
}


def create_model(algorithm: str, track: str, seed: int, c: float, trees: int, threads: int):
    if algorithm == "logistic":
        return LogisticRegression(C=c, max_iter=1500, random_state=seed)
    if algorithm == "forest":
        return RandomForestClassifier(n_estimators=trees, random_state=seed, n_jobs=threads)
    if algorithm == "svm":
        if track == "matched":
            return SVC(C=c, kernel="rbf", cache_size=512)
        return LinearSVC(C=c, dual=False, max_iter=5000, random_state=seed)
    raise ValueError("Unknown classical algorithm.")


def scores(model, encoded) -> np.ndarray:
    if hasattr(model, "predict_proba"):
        return model.predict_proba(encoded)[:, 1]
    return model.decision_function(encoded)
