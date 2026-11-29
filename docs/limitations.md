# Limitations and future scope

- **Simulator scaling**. Exact state-vector memory grows roughly as \(2^n\) for \(n\) qubits. Differentiating through the simulator increases compute and memory use. The experiments target two to six qubits on CPU.
- **Representation bottleneck**. The default model compresses 42 raw fields and their encoded representation into four angles. Small-variance but class-relevant patterns can disappear. Min–max clipping can flatten some extreme records.
- **Exact and near duplicates**. The official test set includes 8,541 exact predictor matches with the training split. The secondary analysis removes exact matches only. Time- or host-grouped partitions would need additional metadata.
- **Dataset age and shift**. The benchmark documents a particular environment and attack distribution. Generalization to newer, differently instrumented, or sparse attack traffic remains unverified.
- **Rare attack categories**. With only 44 Worms in the official test split, a few errors can move its category error rate substantially. Category breakdowns describe binary predictions and depend on the recorded labels.
- **Operational trade-offs**. The chosen thresholds produce substantial false-positive rates. Scores are uncalibrated. An operational system would need independent calibration and threshold selection tied to analyst capacity and the costs of misses.
- **Statistical scope**. The reported benchmark uses a single seed. A similarly sized classical neural ablation, temporal evaluation and repeated seeds would help identify which differences persist.
- **Hardware scope**. Measurements are analytic and generated on a CPU simulator. Shot noise, readout error, coupling constraints and hardware execution latency were outside the measured scope. The experiments establish no quantum advantage.
- **Application scope**. Historical replay runs inference on held-out rows. The local demo has no packet capture, production deployment or durable prediction-history storage.

Next studies could compare newer labeled traffic, add a matched classical neural ablation, evaluate threshold and calibration trade-offs, then investigate larger or noise-aware circuits on simulators and hardware. Real-time integration would require validated network-sensor feature extraction, drift monitoring and a separate operational evaluation.
