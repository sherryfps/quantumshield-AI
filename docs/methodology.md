# Methodology

## Research question

Can a hybrid quantum–classical classifier achieve competitive binary network intrusion detection performance compared with classical models fitted on equivalent features and records?

## Splits and sampling

The official training and test CSVs are used as supplied. Predictors are the three categorical columns `proto`, `service`, and `state`, plus 39 numeric columns. The binary target is `label`. The row ID and `attack_cat` are excluded from input. Category counts and per-category error rates use the known labels after inference. [Official UNSW-NB15 dataset](https://research.unsw.edu.au/projects/unsw-nb15-dataset)

The training-only split hashes normalized predictors without IDs or outputs. All rows sharing a signature enter the same partition. A stratified split reserves 20% of predictor groups using a representative label per group. A few groups contain different labels, so group stratification is approximate at the row level. The resulting pools hold 140,335 training rows and 35,006 validation rows at seed 42. The standard matched run samples 2,000 training and 1,000 validation rows stratified by binary label. It records hashes of the sampled zero-based positions in canonical order.

The official test CSV is used after fitting the preprocessing and selecting the VQC checkpoint on validation. The complete official test evaluation includes 8,541 rows whose canonical predictors match an official training row. A secondary evaluation excludes these 8,541 rows at scoring time. Reporting both exposes the sensitivity to exact overlaps without changing how any model was fitted. The secondary set can still contain repeated or near-duplicate test rows.

## Feature pipelines

The fitted Scikit-learn ColumnTransformer applies median imputation and z-score standardization to numeric inputs. Categorical blanks become a dedicated missing token, after which OneHotEncoder encodes training categories and ignores unknown categories. Non-numeric and infinite values in raw dataset predictors are audited and converted to missing. Manual inputs reject non-finite values and extra fields.

The matched track applies training-fitted TruncatedSVD to the encoded representation. Its default output has four components. The sample's per-component training range is mapped to \([-\pi, \pi]\) by MinMaxScaler. Values outside that range are clipped at inference. Classical models and the VQC receive the same transformed matrices. The separate full-feature track fits the same column transformations on its larger training pool and omits SVD and angular scaling.

## Optimization and measurement

The VQC sends each component through an RY rotation on its own wire. Two variational layers apply per-wire rotations and CNOTs. Four Pauli-Z expectations feed a trainable affine readout producing one logit. Adam minimizes binary cross-entropy with positive-class weighting equal to the training count ratio of normal to attack. Validation F1 at a fixed sigmoid threshold of 0.5 chooses the checkpoint, with lower validation loss breaking ties. Patience controls early stopping. The implementation records the peak quantum gradient norm and the L2 change from the initial to the saved quantum weights. [PennyLane PyTorch interface](https://docs.pennylane.ai/en/stable/introduction/interfaces/torch.html)

Classical models use fixed hyperparameters from the CLI and estimator-native 0.5 score or zero margin thresholds. None of the thresholds are optimized using test data. Scores are not calibrated for operational probability interpretation. Training duration covers estimator fitting and VQC validation during training, with shared preprocessing fit measured separately. Single-record latency is the median and 95th percentile over 15 warmed measurements including transformation and scoring. Batch scorer time excludes preprocessing. Timings depend on CPU scheduling and estimator configuration.

Metrics include positive-class precision, recall and F1, accuracy, balanced accuracy, ROC-AUC, trapezoidal PR-AUC, average precision, FPR, FNR and the full confusion matrix. Positive means attack. Reported AUCs use all predictions, while displayed curves use at most 300 sampled points for visualization. FPR is FP divided by all known normal records and FNR is FN divided by all known attacks.

Width sweeps compare 2, 4, and 6 qubits at depth 2, varying the SVD output dimension as required by the circuit. Depth sweeps compare 1, 2, and 3 layers at width 4. The experiments keep the sampled row indices, seed and optimization settings fixed. Sweep results are descriptive validation comparisons. Because width also changes the input representation, this sweep measures a joint feature-dimension and circuit-width effect.
