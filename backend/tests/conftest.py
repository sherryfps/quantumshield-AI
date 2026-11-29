import numpy as np
import pandas as pd
import pytest

from app.ml.artifacts import ArtifactStore
from app.ml.dataset import FILES, NUMERIC, load_dataset
from scripts.train import parse_args, run_training


def traffic_fixture(count, seed):
    rng = np.random.default_rng(seed)
    label = np.arange(count) % 2
    frame = pd.DataFrame({name: rng.random(count) + label for name in NUMERIC})
    frame["proto"] = np.where(label, "tcp", "udp")
    frame["service"] = np.where(label, "http", "-")
    frame["state"] = "FIN"
    frame["id"] = range(count)
    frame["attack_cat"] = np.where(label, "Generic", "Normal")
    frame["label"] = label
    return frame


@pytest.fixture(scope="session")
def dataset_dir(tmp_path_factory):
    base = tmp_path_factory.mktemp("dataset")
    training, testing = traffic_fixture(120, 30), traffic_fixture(40, 40)
    training.iloc[2] = training.iloc[0]
    testing.iloc[0] = training.iloc[0]
    testing.loc[1, "dur"] = 1e8
    testing.loc[2, "service"] = "unseen"
    training.loc[3, "dur"] = np.inf
    training.loc[4, "dur"] = np.nan
    training.to_csv(base / FILES["training"], index=False)
    testing.to_csv(base / FILES["testing"], index=False)
    return base


@pytest.fixture(scope="session")
def trained_run(dataset_dir, tmp_path_factory):
    base = tmp_path_factory.mktemp("artifacts")
    store = ArtifactStore(base / "models", base / "experiments")
    data = load_dataset(dataset_dir)
    args = parse_args(["--profile", "smoke", "--samples", "72", "--validation-samples", "18", "--trees", "5"])
    run = run_training(data, args, store)
    return store, run
