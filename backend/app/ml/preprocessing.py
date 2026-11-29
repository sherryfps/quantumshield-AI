import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.decomposition import TruncatedSVD
from sklearn.impute import SimpleImputer
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import MinMaxScaler, OneHotEncoder, StandardScaler

from app.ml.dataset import CATEGORICAL, NUMERIC, Partition


def preprocessing(dimensions: int | None, seed: int) -> Pipeline:
    categorical = Pipeline([
        ("impute", SimpleImputer(strategy="constant", fill_value="__missing__", keep_empty_features=True)),
        ("one_hot", OneHotEncoder(handle_unknown="ignore")),
    ])
    numeric = Pipeline([
        ("impute", SimpleImputer(strategy="median", keep_empty_features=True)),
        ("scale", StandardScaler()),
    ])
    encode = ColumnTransformer([("numeric", numeric, NUMERIC), ("category", categorical, CATEGORICAL)])
    steps = [("encode", encode)]
    if dimensions:
        steps.extend([
            ("reduce", TruncatedSVD(n_components=dimensions, random_state=seed)),
            ("angles", MinMaxScaler(feature_range=(-np.pi, np.pi), clip=True)),
        ])
    return Pipeline(steps)


def train_validation_indices(partition: Partition, seed: int) -> tuple[np.ndarray, np.ndarray]:
    """Keep exact predictor groups on one side of the validation boundary."""
    _, representatives = np.unique(partition.signatures, return_index=True)
    _, validation_groups = train_test_split(
        representatives, test_size=0.2, random_state=seed, stratify=partition.labels[representatives]
    )
    mask = np.isin(partition.signatures, partition.signatures[validation_groups])
    return np.flatnonzero(~mask), np.flatnonzero(mask)


def stratified_sample(indices: np.ndarray, labels: np.ndarray, amount: int | None, seed: int) -> np.ndarray:
    if amount is None or amount >= len(indices):
        return indices.copy()
    sample, _ = train_test_split(indices, train_size=amount, random_state=seed, stratify=labels[indices])
    return np.sort(sample)
