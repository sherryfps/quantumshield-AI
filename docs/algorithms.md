# Algorithms

| Algorithm | Matched features | Full features | Output used |
| --- | --- | --- | --- |
| Logistic Regression | L2-regularized linear logistic model | Same estimator fitted in encoded space | Native attack score, threshold 0.5 |
| Random Forest | 100 trees with bootstrap voting | Same estimator fitted in encoded space | Mean attack score, threshold 0.5 |
| Support Vector Machine | RBF-kernel SVC | LinearSVC for laptop-scale training | Signed margin, threshold 0 |
| Variational Quantum Classifier | RY embedding, trainable entanglers, Z expectations and affine readout | Uses the reduced track | Sigmoid score, threshold 0.5 |

Logistic regression learns an additive linear logit. A random forest averages predictions from trees that fit non-linear feature interactions. An SVM fits a margin between classes. The RBF variant can learn non-linear boundaries on small samples, while the linear variant fits the larger full-feature pool more efficiently. Reported inference values remain uncalibrated.

## PennyLane circuit

For an encoded record with angles \(x_i\), the QNode prepares each wire in \(|0\rangle\) and applies \(R_Y(x_i)\). Each variational layer applies one `Rot` gate per wire with three trainable angles. It then applies CNOTs from wire \(i\) to wire \((i+r)\bmod n\) for the layer's range \(r\). The default four-qubit circuit uses ranges 1 and 2. Two-qubit circuits reuse range 1 to stay within their wire count. [StronglyEntanglingLayers reference](https://docs.pennylane.ai/en/stable/code/api/pennylane.StronglyEntanglingLayers.html)

The QNode outputs \(z_i=\langle Z_i\rangle\) for each wire. Those values are in \([-1,1]\). A PyTorch linear layer computes \(b+\sum_i w_i z_i\). Training uses this logit directly in `BCEWithLogitsLoss`. Prediction uses the sigmoid of the logit. `default.qubit` calculates exact state-vector expectations and supports differentiation through the simulator. `qml.qnn.TorchLayer` registers the quantum weights in the PyTorch module, so Adam updates the circuit and readout together. [TorchLayer reference](https://docs.pennylane.ai/en/stable/code/api/pennylane.qnn.TorchLayer.html)

At four qubits and depth two the circuit has \(4\cdot2\cdot3=24\) trainable rotation parameters. The readout adds five weights including the bias. The lab decomposes the same QNode used for training and draws the rotation and entangling gates using the saved weights or explicitly untrained zero weights. Its demonstration angles are fixed so circuit changes can be compared.

## Interpretability

In the matched track, permutation importance measures the mean change in validation F1 after shuffling each of the SVD components three times. These are component sensitivities. In the full-feature track the forest reports impurity importance and the linear models report absolute standardized or one-hot coefficient magnitudes. Importance rankings are descriptive and can change with correlated features or duplicated records. The quantum workbench exposes circuit structure, measured expectations, gradient norms and sweep results. Category-level error counts describe aggregate mistakes using the known attack categories.
