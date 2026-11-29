# QuantumShield AI capstone report

## Abstract

Network intrusion detection requires finding malicious traffic without overwhelming analysts with false alarms. This study implements a hybrid quantum–classical binary classifier and compares it with logistic regression, Random Forest, and a support vector machine using the official UNSW-NB15 partitions. A training-only transformation compresses tabular predictors into rotation angles for a four-qubit PennyLane circuit. PyTorch backpropagation optimizes the circuit and a classical readout. The study compares all four estimators on identical sampled rows and adds a separate full-feature classical benchmark. In the matched experiment the VQC achieved 0.8003 F1, between logistic regression at 0.7760 and the SVM and Random Forest at 0.8137 and 0.8409. The capstone contributes a reproducible comparison and a working dashboard for inspecting predictions, circuit behavior, and overlap sensitivity.

## Problem statement

Intrusion detection systems use policy, signatures, anomaly scoring, or supervised classifiers to surface suspicious activity. A learned detector needs representative labels and features, and its measured error can change under network drift or duplicated traffic. A quantum circuit offers a tunable feature map with entangling operations. Its contribution can be examined by comparing it with classical models trained on an identical reduced input. The experiment investigates detection quality and runtime on a local simulator.

## Objectives

1. Validate the official dataset schema and report missingness, distributions, duplicate predictors, and conflicting-label groups.
2. Train and reload a four-qubit VQC, recording nonzero gradients and changes in the saved quantum parameters.
3. Fit three classical estimators on the same reduced data and separately on the full encoded feature space.
4. Evaluate the primary checkpoints across the complete official test partition and quantify sensitivity to exact predictor overlap.
5. Compare widths 2, 4, and 6 and depths 1, 2, and 3 using controlled validation rows.
6. Provide an interface for binary prediction, real historical replay, circuit inspection, and reproducible experiment reporting.

## Literature review

Denning's intrusion-detection model describes identifying security violations through monitored deviations from expected behavior. Paxson's Bro shows how network events and policy can be combined in passive monitoring. These precedents illustrate the importance of which traffic information is available and how an alert is interpreted. [Denning, 1987](https://ieeexplore.ieee.org/abstract/document/1702202) · [Paxson, 1999](https://doi.org/10.1016/S1389-1286(99)00112-7)

Sommer and Paxson discuss the difficulty of deploying supervised network intrusion detection outside controlled experiments. The UNSW-NB15 benchmark gives a common set of features and official partitions to support comparison, while operational validity remains a separate question. [Sommer and Paxson, 2010](https://doi.org/10.1109/SP.2010.25) · [UNSW-NB15 research site](https://research.unsw.edu.au/projects/unsw-nb15-dataset)

Schuld and colleagues investigate parametrized quantum circuits for classification. Havlíček and colleagues study quantum feature maps and variational and kernel-based classifiers. Bergholm and colleagues describe PennyLane's differentiation of hybrid quantum–classical computations. QuantumShield AI adopts angle encoding and combines measured expectations with a classical readout. It uses classical state-vector simulation for reproducibility. [Schuld et al.](https://arxiv.org/abs/1804.00633) · [Havlíček et al.](https://www.nature.com/articles/s41586-019-0980-2) · [Bergholm et al.](https://arxiv.org/abs/1811.04968)

## Methodology

The pipeline validates labels and removes ID and category fields. It reserves validation groups from the training partition using predictor signatures to avoid exact group crossover. Imputation, one-hot encoding, scaling, SVD, and angle scaling are fitted using the selected training rows. The VQC uses RY angle encoding, two StronglyEntanglingLayers, and four Pauli-Z readouts. Adam minimizes weighted binary cross-entropy, and validation F1 selects the checkpoint. The baseline algorithms are logistic regression, random forest, and SVM. F1, recall, FPR, AUCs, confusion matrices and runtime are measured on saved models. [Methodology and evaluation protocol](methodology.md) · [Algorithms and circuit](algorithms.md)

## Results and discussion

Four comparable four-feature models were fitted on 2,000 records. The four-qubit checkpoint had 0.7401 accuracy, 0.8003 F1, 0.9460 attack recall, and 0.5122 FPR. The matched Random Forest had the highest test F1 at 0.8409. The full-feature Random Forest reached 0.8923 F1 and 0.2744 FPR under a different representation and with more training data. Excluding exact train/test predictor overlaps reduced VQC F1 to 0.7764. The gradient and weight diagnostics verify that the variational circuit was trained. Additional circuit variants have validation results only. [Measured results and artifact IDs](results.md)

## Conclusion and future scope

The prototype demonstrates end-to-end binary intrusion detection with a trainable simulated quantum circuit. In this experiment the quantum model beat one matched baseline on F1 and trailed two. Its false-positive rate, single-seed evaluation, old dataset, and exponential simulator cost limit the claims. Future work can repeat the benchmark across seeds, add a parameter-matched classical neural model, improve score calibration, and validate on newer traffic. Noise-aware simulation and hardware runs could then examine hardware effects. A network sensor integration would need compatible feature extraction and separate operational validation. [Limitations and future scope](limitations.md)
