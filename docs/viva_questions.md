# Viva questions and answers

1. **What is the project's research question?** Can a hybrid model achieve competitive binary intrusion detection on equivalent features and data splits?
2. **Why investigate quantum computing?** A variational circuit provides a nonlinear trainable representation built from single- and two-qubit gates. The comparison tests whether that representation helps here.
3. **Why use UNSW-NB15?** It provides labeled flow features, multiple attack categories and an official training/test partition for reproducible comparisons.
4. **What does the model predict?** Binary class 0 for normal or 1 for attack.
5. **What is `attack_cat` used for?** Dataset distribution and per-category error analysis using the known ground truth.
6. **Why remove ID?** Row identifiers can encode ordering and partition artifacts instead of traffic characteristics.
7. **Why create a validation split?** Validation selects the VQC checkpoint before official test scoring.
8. **What is leakage?** Leakage is information unavailable at prediction time entering model fitting or selection, for example when fitting input scaling using test rows.
9. **How do you detect repeated predictors?** Normalize the feature values and hash the predictor columns while excluding targets and IDs.
10. **How do you prevent train/validation duplicate overlap?** Keep all records with one predictor signature in the same training or validation group.
11. **How do official train/test duplicates affect the results?** They can make held-out scores optimistic. The app shows the official result and a sensitivity result excluding 8,541 matched test rows.
12. **How are missing numeric values handled?** The median of the relevant training column is used.
13. **What happens to an unknown protocol?** OneHotEncoder uses `handle_unknown="ignore"`, so all learned indicators for that field are zero.
14. **Why use SVD?** The circuit has one angle per wire, so SVD compresses the encoded predictors into the required dimension. It can work with a sparse representation.
15. **Why four qubits?** Four components yield a tractable 16-amplitude simulator and provide room for nontrivial entanglement patterns.
16. **What is a qubit?** A two-level quantum system described by complex amplitudes for the basis states \(|0\rangle\) and \(|1\rangle\).
17. **What is a quantum gate?** A reversible transformation on one or more wires. Here RY rotates an input wire, Rot applies editable angles, and CNOT couples wires.
18. **What is superposition?** A state with nonzero amplitudes for multiple basis states.
19. **What is entanglement?** A joint quantum state that cannot be written as independent states on its constituent wires.
20. **How are features encoded?** SVD components are scaled to \([-\pi,\pi]\) and applied as RY rotation angles, one per wire.
21. **What is a VQC?** A variational quantum classifier learns parameterized gates so its measured output helps predict a class.
22. **What exact circuit runs?** AngleEmbedding, StronglyEntanglingLayers with Rot and CNOT gates, and one Pauli-Z expectation per wire.
23. **How many quantum parameters are trained?** There are three angles per wire per layer, giving 24 angles at four wires and two layers.
24. **How does the quantum layer connect to AI?** Four expectations feed a PyTorch affine readout that produces a binary logit.
25. **What do the Pauli-Z expectations mean?** An expectation is the probability of measuring 0 minus the probability of measuring 1 on a wire for this observable.
26. **How does backpropagation work?** PyTorch differentiates the loss through the readout and PennyLane's differentiable simulator into the gate angles.
27. **How do you prove the circuit learned?** The standard run recorded peak quantum gradient norm 0.60474 and a saved quantum weight change of 2.84679 in L2 norm.
28. **What loss and optimizer are used?** Weighted binary cross-entropy with logits and Adam.
29. **Why use a simulator?** It allows repeatable CPU experiments, analytic expectation values, and straightforward gradient verification.
30. **How does the model differ from traditional ML?** Its nonlinear representation is computed by a variational quantum circuit and its final decision uses a classical layer.
31. **Why use two tracks?** The matched setting controls sample and representation differences. The full-feature track tests what classical models can achieve with richer input and more data.
32. **Is the VQC faster than Random Forest?** Its matched fit took longer. Warm single-record latency depends on pipeline overhead, threading, hardware, and batch size. It cannot establish a general speed advantage.
33. **What are FPR and FNR?** FPR is the fraction of known normal records flagged as attacks. FNR is the fraction of known attacks missed.
34. **Why report F1 and PR-AUC?** F1 summarizes thresholded positive precision and recall. PR-AUC summarizes their trade-off across thresholds.
35. **Does an output of 0.8 mean 80% chance of attack?** Calibration would be needed to make that claim. This project displays uncalibrated scores and the decision threshold.
36. **Is quantum advantage established?** No. The primary VQC ran on a classical CPU simulator and two matched classical models scored higher on F1.
37. **What does the width sweep measure?** The joint effect of changing qubit count and the number of SVD components at fixed depth.
38. **What are the main limitations?** Single-seed and dataset-specific results, exact and near duplicates, information loss from reduction, high false positives, and simulator scaling.
39. **What should be studied next?** Additional seeds, a small classical neural ablation, calibration, modern traffic, and noise-aware hardware experiments.
40. **What does Historical Dataset Replay do?** It runs the selected checkpoint on held-out flow records and separately displays their recorded labels.
