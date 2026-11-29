import numpy as np
import pytest
import torch

from app.ml.artifacts import encoded_scores
from app.ml.dataset import load_dataset
from app.quantum.circuit import VariationalClassifier, describe_circuit


@pytest.mark.parametrize("qubits,depth", [(2, 3), (4, 2), (6, 1)])
def test_real_circuit_shapes_and_gradients(qubits, depth):
    torch.manual_seed(42)
    model = VariationalClassifier(qubits, depth)
    features = torch.linspace(-1.2, 1.2, 3 * qubits).reshape(3, qubits)
    assert model.quantum(features).shape == (3, qubits)
    output = model(features)
    assert output.shape == (3,)
    output.square().sum().backward()
    assert torch.linalg.vector_norm(model.quantum.weights.grad) > 0
    diagram = describe_circuit(qubits, depth)
    assert not diagram["trained"]
    assert len(diagram["example_expectations"]) == qubits
    assert diagram["quantum_parameters"] == qubits * depth * 3
    assert "RY" in diagram["diagram"] and "Rot" in diagram["diagram"]


def test_smoke_training_and_serialization(dataset_dir, trained_run):
    store, run = trained_run
    assert {model["algorithm"] for model in run["models"]} == {"logistic", "forest", "svm", "vqc"}
    assert store.list()[0]["id"] == run["id"]
    data = load_dataset(dataset_dir)
    for entry in run["models"]:
        first, model = store.load(run, entry)
        second, same_model = store.load(run, entry)
        features = data.testing.predictors.iloc[:4]
        prediction = encoded_scores(model, entry["algorithm"], first.transform(features))
        restored = encoded_scores(same_model, entry["algorithm"], second.transform(features))
        assert np.allclose(prediction, restored)
        assert entry["test"]["records"] == 40
        assert entry["test_without_training_duplicates"]["records"] == 39
        if entry["algorithm"] == "vqc":
            assert entry["quantum_weight_delta"] > 0
            assert entry["peak_quantum_gradient"] > 0
            assert describe_circuit(4, 2, model)["trained"]
