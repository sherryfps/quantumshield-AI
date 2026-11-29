# Experimental results

The standard four-qubit run and the full-feature classical run both evaluated all **82,332** official test records. Results below come from the saved run manifests. All metrics are proportions and larger FPR is worse.

## Matched features

Run `matched-standard-20261118-183904-af5e8d99` used four features, 2,000 training rows and 1,000 validation rows. All four estimators used the same sample indices and transformed data.

| Model | Validation F1 | Official accuracy | Official F1 | Attack recall | FPR | ROC-AUC | F1 excluding training overlaps |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Logistic Regression | 0.9097 | 0.7050 | 0.7760 | 0.9284 | 0.5688 | 0.7421 | 0.7485 |
| Random Forest | 0.9426 | 0.7967 | 0.8409 | 0.9755 | 0.4223 | 0.9130 | 0.8216 |
| RBF SVM | 0.9366 | 0.7545 | 0.8137 | 0.9740 | 0.5145 | 0.7199 | 0.7925 |
| Four-qubit VQC | 0.9229 | 0.7401 | 0.8003 | 0.9460 | 0.5122 | 0.7767 | 0.7764 |

The VQC checkpoint came from epoch 8 of 14. Its peak measured quantum gradient norm was 0.60474 and its quantum weight L2 change was 2.84679. The checkpoint scored above logistic regression on official F1 and below the RBF SVM and random forest. Random Forest also retained the highest F1 after excluding the 8,541 overlapping rows. The VQC's 51.22% false-positive rate limits its use for operational alerting at the measured threshold.

## Full-feature classical track

Run `full-standard-20261118-183904-b3f3733a` used 140,335 training rows and 35,006 validation rows in a separate encoded feature space. It used a linear SVM to keep training practical on CPU.

| Model | Validation F1 | Official accuracy | Official F1 | Attack recall | FPR | F1 excluding training overlaps |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Logistic Regression | 0.9543 | 0.8095 | 0.8489 | 0.9721 | 0.3898 | 0.8298 |
| Random Forest | 0.9672 | 0.8690 | 0.8923 | 0.9860 | 0.2744 | 0.8794 |
| Linear SVM | 0.9552 | 0.8133 | 0.8533 | 0.9865 | 0.3989 | 0.8352 |

This track shows what conventional models achieved with more records and predictors. Its scores cannot isolate the effect of replacing the quantum circuit.

## Width and depth on validation

The runs below used the same matched train and validation row indices. Additional configurations were evaluated on validation only.

| Qubits | Layers | Validation F1 | Official test status |
| ---: | ---: | ---: | --- |
| 2 | 2 | 0.8823 | Not yet evaluated |
| 4 | 1 | 0.9060 | Not yet evaluated |
| 4 | 2 | 0.9229 | Evaluated |
| 4 | 3 | 0.9299 | Not yet evaluated |
| 6 | 2 | 0.9260 | Not yet evaluated |

The larger widths and the third layer show slightly higher single-seed validation F1. Width also changes the number of retained SVD components. Repeated seeds and controlled representations would be needed before attributing the differences to circuit capacity.

## Reproduce and inspect

The dataset fingerprint is `d1853408b21bf5d80cc15ed8d57c5b1ba4894e569cd41810b89699feb00677cd`. The measured runs used seed 42, Python 3.12.13, PennyLane 0.45.1, CPU PyTorch 2.8.0 and Scikit-learn 1.7.2. Each manifest has the complete package versions, runtime, fitted model parameters, seed, sample hashes, confusion matrices and curves.

From the app, open Model Comparison for test metrics and Experiment Workbench for widths, depths, and checkpoints. Offline figures are under `experiments/plots/<run-id>/`. Each evaluated run includes comparative metrics, confusion matrices, latency and training time, plus an interactive `curves.html` file.
