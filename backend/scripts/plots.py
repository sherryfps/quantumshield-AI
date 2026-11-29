import argparse

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
import plotly.graph_objects as go
from plotly.subplots import make_subplots
from sklearn.metrics import ConfusionMatrixDisplay

from app.ml.artifacts import ArtifactStore

TRACKS = {"matched": "Matched features", "full": "Full features"}
NAMES = {"vqc": "Quantum VQC", "svm": "SVM", "logistic": "Logistic", "forest": "Random Forest"}
COLORS = ("#147b8c", "#7151a6", "#3085b4", "#b56738")


def _save(figure, destination, filename):
    figure.tight_layout()
    figure.savefig(destination / filename, dpi=155, bbox_inches="tight")
    plt.close(figure)


def _benchmarks(run, destination, context):
    models = [model for model in run["models"] if model.get("test")]
    if not models:
        return
    names = [NAMES[model["algorithm"]] for model in models]
    positions = np.arange(len(models))
    figure, axes = plt.subplots(1, 3, figsize=(13, 4), layout="constrained")
    for axis, metrics, title in zip(axes, [("accuracy", "f1"), ("precision", "recall"), ("fpr", "fnr")],
                                     ("Accuracy and F1", "Detection", "Error rates"), strict=True):
        for index, metric in enumerate(metrics):
            values = [model["test"][metric] for model in models]
            axis.bar(positions + (index - .5) * .34, values, .34, label=metric.upper(), color=COLORS[index])
        axis.set_xticks(positions, names, rotation=18, ha="right")
        axis.set_ylim(0, 1.13)
        axis.set_yticks(np.linspace(0, 1, 6))
        axis.set_axisbelow(True)
        axis.grid(axis="y", alpha=.18)
        axis.set_title(title)
        axis.legend(fontsize=8)
    figure.suptitle(context + " · official test")
    figure.savefig(destination / "metrics.png", dpi=155)
    plt.close(figure)

    figure, axes = plt.subplots(1, len(models), figsize=(3.25 * len(models), 3.7), squeeze=False)
    for axis, name, model in zip(axes[0], names, models, strict=True):
        ConfusionMatrixDisplay(np.array(model["test"]["confusion"]), display_labels=["Normal", "Attack"]).plot(
            ax=axis, colorbar=False, cmap="Blues", values_format="d"
        )
        axis.set_title(name)
    figure.suptitle(context + " · official test")
    _save(figure, destination, "confusion.png")

    figure, axes = plt.subplots(1, 2, figsize=(10, 4))
    for axis, key, title in zip(axes, ("training_seconds", "inference_ms"),
                               ("Estimator training time (s)", "Median single-record latency (ms)"), strict=True):
        axis.barh(names, [model[key] for model in models], color=COLORS[:len(models)])
        axis.set_title(title)
    figure.suptitle(context + " · runtime")
    _save(figure, destination, "runtime.png")

    curves = make_subplots(rows=1, cols=2, subplot_titles=["ROC", "Precision–recall"])
    for index, (model, name) in enumerate(zip(models, names, strict=True)):
        for column, key in enumerate(("roc", "pr"), start=1):
            points = model["test"].get(key)
            if points:
                x, y = zip(*points, strict=True)
                curves.add_trace(go.Scatter(
                    x=x, y=y, name=name, mode="lines", legendgroup=name, showlegend=column == 1,
                    line={"color": COLORS[index]},
                ), row=1, col=column)
    for column, x, y in [(1, "False-positive rate", "Recall"), (2, "Recall", "Precision")]:
        curves.update_xaxes(title_text=x, range=[0, 1], row=1, col=column)
        curves.update_yaxes(title_text=y, range=[0, 1.02], row=1, col=column)
    curves.update_layout(title=context + " · official test", template="plotly_white")
    curves.write_html(destination / "curves.html", include_plotlyjs=True)


def _quantum(run, runs, destination, context):
    quantum = next((model for model in run["models"] if model.get("history")), None)
    if quantum is None:
        return
    history = quantum["history"]
    figure, axes = plt.subplots(1, 2, figsize=(10, 4))
    epochs = [entry["epoch"] for entry in history]
    for key, label in [("train_loss", "Training"), ("validation_loss", "Validation")]:
        axes[0].plot(epochs, [entry[key] for entry in history], label=label)
    axes[0].set(xlabel="Epoch", ylabel="Weighted BCE")
    axes[0].legend()
    axes[1].plot(epochs, [entry["validation_f1"] for entry in history], label="Validation F1")
    axes[1].axvline(quantum["best_epoch"], color="#7258bb", linestyle="--", label="Saved checkpoint")
    axes[1].set(xlabel="Epoch", ylabel="F1", ylim=(0, 1))
    axes[1].legend()
    figure.suptitle(context + " · VQC training history")
    _save(figure, destination, "training.png")

    for variable, fixed in [("qubits", "depth"), ("depth", "qubits")]:
        controls = (fixed, "training_index_sha256", "validation_index_sha256", "seed",
                    "batch_size", "max_epochs", "learning_rate", "patience")
        values = {}
        for candidate in [run, *runs]:
            if (candidate["track"] != "matched" or candidate["dataset_fingerprint"] != run["dataset_fingerprint"]
                    or any(candidate["config"][key] != run["config"][key] for key in controls)):
                continue
            for model in candidate["models"]:
                if model["algorithm"] == "vqc":
                    values.setdefault(candidate["config"][variable], model["validation"]["f1"])
        if len(values) < 2:
            continue
        figure, axis = plt.subplots(figsize=(6, 4))
        parameters = sorted(values)
        axis.bar([str(value) for value in parameters], [values[value] for value in parameters], color=COLORS[-1])
        axis.set(xlabel="Qubits" if variable == "qubits" else "Entangling layers",
                 ylabel="Validation F1", ylim=(0, 1), title=f"Matched features · fixed {fixed} = {run['config'][fixed]}")
        _save(figure, destination, f"{variable}.png")


def main() -> None:
    parser = argparse.ArgumentParser(description="Export benchmark plots from saved measurements.")
    parser.add_argument("--run", help="Experiment ID. Exports all runs by default.")
    args = parser.parse_args()
    store = ArtifactStore()
    runs = store.list()
    selected = [run for run in runs if args.run is None or args.run == run["id"]]
    if not selected:
        parser.error("No saved experiments found for this selection.")
    for run in selected:
        destination = store.experiments / "plots" / run["id"]
        destination.mkdir(parents=True, exist_ok=True)
        context = f"{TRACKS[run['track']]} · {run['config']['selected_feature_count']} features"
        _benchmarks(run, destination, context)
        _quantum(run, runs, destination, context)
        print(destination)


if __name__ == "__main__":
    main()
