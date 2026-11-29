from math import pi

import pennylane as qml
import torch
from torch import nn

QUBITS = (2, 4, 6)
DEPTHS = (1, 2, 3)


def circuit(qubits: int, depth: int):
    if qubits not in QUBITS or depth not in DEPTHS:
        raise ValueError("Choose 2, 4 or 6 qubits and 1–3 layers.")
    wires = range(qubits)
    ranges = tuple(layer % (qubits - 1) + 1 for layer in range(depth))
    device = qml.device("default.qubit", wires=wires)

    @qml.qnode(device, interface="torch", diff_method="backprop")
    def qnode(inputs, weights):
        qml.AngleEmbedding(inputs, wires=wires, rotation="Y")
        qml.StronglyEntanglingLayers(weights, wires=wires, ranges=ranges)
        return [qml.expval(qml.PauliZ(wire)) for wire in wires]

    return qnode, qml.StronglyEntanglingLayers.shape(n_layers=depth, n_wires=qubits), ranges


class VariationalClassifier(nn.Module):
    def __init__(self, qubits: int, depth: int):
        super().__init__()
        self.qnode, shape, self.ranges = circuit(qubits, depth)
        self.quantum = qml.qnn.TorchLayer(self.qnode, {"weights": shape})
        self.readout = nn.Linear(qubits, 1)

    def forward(self, inputs):
        return self.readout(self.quantum(inputs)).squeeze(-1)


def describe_circuit(qubits: int, depth: int, model: VariationalClassifier | None = None) -> dict:
    qnode, shape, ranges = circuit(qubits, depth)
    angles = torch.linspace(-pi / 4, pi / 4, qubits)
    weights = model.quantum.weights.detach() if model is not None else torch.zeros(shape)
    with torch.no_grad():
        measurements = [float(value) for value in qnode(angles, weights)]
    drawing = qml.draw(qnode, level="device", decimals=2, max_length=106)(angles, weights)
    return {
        "qubits": qubits, "depth": depth, "simulator": "default.qubit",
        "encoding": "AngleEmbedding (RY)", "ansatz": "StronglyEntanglingLayers",
        "measurement": "Pauli-Z expectation per qubit", "ranges": list(ranges),
        "quantum_parameters": depth * qubits * 3, "classical_parameters": qubits + 1,
        "trained": model is not None, "diagram": drawing,
        "example_angles": angles.tolist(), "example_expectations": measurements,
    }
