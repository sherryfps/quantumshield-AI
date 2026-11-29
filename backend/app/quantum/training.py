from copy import deepcopy

import numpy as np
import torch
from torch import nn
from torch.utils.data import DataLoader, TensorDataset

from app.ml.metrics import binary_metrics
from app.quantum.circuit import VariationalClassifier


def scores(model, encoded, chunk: int = 128) -> np.ndarray:
    inputs = torch.as_tensor(encoded, dtype=torch.float32)
    with torch.inference_mode():
        return torch.cat([model(batch).sigmoid() for batch in inputs.split(chunk)]).numpy()


def fit_quantum(qubits, depth, train_x, train_y, val_x, val_y, *, seed, epochs, batch_size, learning_rate, patience):
    with torch.random.fork_rng(devices=[]):
        torch.manual_seed(seed)
        return _fit(qubits, depth, train_x, train_y, val_x, val_y, epochs, batch_size, learning_rate, patience)


def _fit(qubits, depth, train_x, train_y, val_x, val_y, epochs, batch_size, learning_rate, patience):
    model = VariationalClassifier(qubits, depth)
    training = TensorDataset(torch.tensor(train_x, dtype=torch.float32), torch.tensor(train_y, dtype=torch.float32))
    validation_x = torch.tensor(val_x, dtype=torch.float32)
    validation_y = torch.tensor(val_y, dtype=torch.float32)
    ratio = float((train_y == 0).sum() / (train_y == 1).sum())
    criterion = nn.BCEWithLogitsLoss(pos_weight=torch.tensor(ratio))
    optimizer = torch.optim.Adam(model.parameters(), lr=learning_rate)
    loader = DataLoader(training, batch_size=batch_size, shuffle=True)
    initial_weights = model.quantum.weights.detach().clone()
    peak_gradient = 0.0
    history = []
    best_rank = (-float("inf"), -float("inf"))
    best_state = None
    best_epoch = 0
    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        for inputs, targets in loader:
            optimizer.zero_grad()
            loss = criterion(model(inputs), targets)
            if not torch.isfinite(loss):
                raise RuntimeError("Quantum training produced a non-finite loss.")
            loss.backward()
            peak_gradient = max(peak_gradient, float(model.quantum.weights.grad.norm()))
            optimizer.step()
            total_loss += float(loss.detach()) * len(targets)
        model.eval()
        with torch.no_grad():
            logits = torch.cat([model(chunk) for chunk in validation_x.split(128)])
            val_loss = float(criterion(logits, validation_y))
            validation = binary_metrics(val_y, logits.sigmoid().numpy(), 0.5)
        history.append({"epoch": epoch, "train_loss": total_loss / len(training),
                        "validation_loss": val_loss, "validation_f1": validation["f1"],
                        "validation_accuracy": validation["accuracy"]})
        print(f"  epoch {epoch:02d}  loss {history[-1]['train_loss']:.4f}  val F1 {validation['f1']:.4f}", flush=True)
        rank = (validation["f1"], -val_loss)
        if rank > best_rank:
            best_rank, best_state, best_epoch = rank, deepcopy(model.state_dict()), epoch
        if epoch - best_epoch >= patience:
            break
    model.load_state_dict(best_state)
    delta = float((initial_weights - model.quantum.weights.detach()).norm())
    if not peak_gradient > 0 or not delta > 0:
        raise RuntimeError("The fitted checkpoint did not update quantum weights.")
    return model.eval(), {
        "history": history, "best_epoch": best_epoch, "epochs": len(history),
        "peak_quantum_gradient": peak_gradient, "quantum_weight_delta": delta, "positive_weight": ratio,
    }
