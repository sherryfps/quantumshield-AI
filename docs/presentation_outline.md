# Faculty presentation outline

| Slide | Title | Content and visual |
| ---: | --- | --- |
| 1 | QuantumShield AI | Project title, team and introduction to hybrid binary intrusion detection |
| 2 | Intrusion detection problem | Detection recall, false alarms and changing traffic distributions |
| 3 | Research question and objectives | Compare equivalent representations and evaluate real predictions |
| 4 | Existing approaches | Policy-based detection, logistic regression, tree ensembles, SVM and VQC literature |
| 5 | Proposed system | Local CPU quantum simulation and a classical readout |
| 6 | Architecture | Diagram from official CSVs through training, persisted artifacts, API and React |
| 7 | Dataset and quality | Partition sizes, attack distribution and 8,541 overlapping test predictors |
| 8 | Training and preprocessing | Grouped validation, stratified sample, encoding, four SVD components and angular scaling |
| 9 | Quantum circuit | QNode diagram with RY, Rot, CNOT and Z expectations |
| 10 | Optimizer and gradient check | Weighted BCE, Adam, validation checkpoint and measured change in quantum weights |
| 11 | Matched results | Official F1, recall and FPR from the four-feature benchmark |
| 12 | Full features and circuit sensitivity | Separate classical track, width and depth validation plots |
| 13 | Application demonstration | Trained model selection, one prediction and historical replay |
| 14 | Conclusion and future scope | VQC comparison, false alarm limitation, calibration, repeated trials and hardware |

Use figures from the saved run's plot directory. Put split, sample size and track on each results slide. Use the official test results only for the evaluated checkpoints and label sweep results as validation.
