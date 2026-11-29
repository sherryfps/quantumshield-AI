import numpy as np
import pandas as pd
import pytest

from app.ml.dataset import FEATURES, FILES, DatasetError, load_dataset, load_partition
from app.ml.preprocessing import preprocessing, stratified_sample, train_validation_indices


def test_quality_and_duplicate_detection(dataset_dir):
    report = load_dataset(dataset_dir).report
    assert report["total_records"] == 160
    assert report["test_overlap_rows"] == 1
    assert report["training"]["feature_duplicates"] == 1
    assert report["training"]["infinite_numeric"]["dur"] == 1
    assert report["training"]["missing"]["dur"] == 1
    assert set(report["ignored_columns"]) == {"attack_cat", "id", "label"}


def test_missing_dataset_and_optional_category(tmp_path, dataset_dir):
    with pytest.raises(DatasetError, match="Place"):
        load_dataset(tmp_path)
    frame = pd.read_csv(dataset_dir / FILES["training"]).drop(columns=["attack_cat"])
    path = tmp_path / "optional.csv"
    frame.to_csv(path, index=False)
    assert load_partition(path).quality["attacks"] == {}
    frame.loc[0, "label"] = 2
    frame.to_csv(path, index=False)
    with pytest.raises(DatasetError, match="binary labels"):
        load_partition(path)
    frame.drop(columns=["proto"]).to_csv(path, index=False)
    with pytest.raises(DatasetError, match="missing columns proto"):
        load_partition(path)


def test_training_preprocessing_has_no_test_or_validation_leakage(dataset_dir):
    data = load_dataset(dataset_dir)
    training, validation = train_validation_indices(data.training, 42)
    assert not set(data.training.signatures[training]).intersection(data.training.signatures[validation])
    assert len(training) + len(validation) == len(data.training.rows)
    sample = stratified_sample(training, data.training.labels, 60, 42)
    assert np.array_equal(sample, stratified_sample(training, data.training.labels, 60, 42))
    subset = data.training.predictors.iloc[sample]
    assert set(subset.columns) == set(FEATURES)
    pipe = preprocessing(4, 42).fit(subset)
    encode = pipe.named_steps["encode"]
    numeric = encode.named_transformers_["numeric"].named_steps["impute"]
    one_hot = encode.named_transformers_["category"].named_steps["one_hot"]
    assert np.isclose(numeric.statistics_[0], subset["dur"].median())
    assert "unseen" not in one_hot.categories_[1]
    test = pipe.transform(data.testing.predictors)
    assert test.shape == (40, 4)
    assert np.isfinite(test).all()
    assert np.max(np.abs(test)) <= np.pi + 1e-12
    assert "unseen" not in one_hot.categories_[1]
