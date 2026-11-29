export type Track = 'matched' | 'full'
export type Traffic = Record<string, number | string | null>

export interface Partition {
  file: string
  records: number
  labels: Record<string, number>
  attacks: Record<string, number>
  columns: string[]
  dtypes: Record<string, string>
  missing: Record<string, number>
  invalid_numeric: Record<string, number>
  infinite_numeric: Record<string, number>
  feature_duplicates: number
  conflicting_label_groups: number
  numeric_summary: Record<string, Record<string, number | null>>
  correlations: Record<string, Record<string, number | null>>
}

export interface Dataset {
  status: 'ready' | 'unavailable'
  message?: string
  fingerprint: string | null
  total_records: number | null
  predictors: number | null
  training: Partition | null
  testing: Partition | null
  test_overlap_rows: number | null
  ignored_columns: string[]
}

export interface Metrics {
  records: number
  accuracy: number
  precision: number
  recall: number
  f1: number
  balanced_accuracy: number | null
  roc_auc: number | null
  pr_auc: number | null
  fpr: number | null
  fnr: number | null
  confusion: number[][]
  roc: [number, number][] | null
  pr: [number, number][] | null
}

export interface ExperimentModel {
  id: string
  algorithm: string
  name: string
  configuration: Record<string, unknown>
  validation: Metrics
  test: Metrics | null
  test_without_training_duplicates: Metrics | null
  training_seconds: number
  inference_ms: number | null
  inference_p95_ms: number | null
  epochs: number | null
  best_epoch: number | null
  peak_quantum_gradient: number | null
  quantum_weight_delta: number | null
  history: { epoch: number; train_loss: number; validation_loss: number; validation_f1: number }[] | null
  errors_by_category: { category: string; total: number; errors: number }[] | null
  importance: { method: string; space: string; values: { feature: string; importance: number }[] } | null
}

export interface Experiment {
  id: string
  name: string
  created_at: string
  track: Track
  dataset_fingerprint: string
  config: Record<string, unknown> & {
    profile: string
    seed: number
    qubits: number | null
    depth: number | null
    training_rows: number
    validation_rows: number
    selected_feature_count: number
    training_index_sha256: string
    validation_index_sha256: string
  }
  versions: Record<string, string>
  preprocessing_seconds: number
  models: ExperimentModel[]
}

export interface Model {
  id: string
  name: string
  algorithm: string
  track: Track
  run_id: string
  evaluated: boolean
}

export interface Prediction {
  model_id: string
  algorithm: string
  track: Track
  classification: 'Normal' | 'Attack'
  label: 0 | 1
  score: number
  score_kind: string
  threshold: number
  inference_ms: number
  timing_scope: string
  imputed_features: string[]
  replay_index: number | null
  ground_truth: number | null
  ground_truth_category: string | null
}

export interface ReplaySample {
  index: number
  features: Traffic
  label: 0 | 1
  category: string | null
}

export interface FeatureSchema {
  numeric: string[]
  categorical: string[]
  max_batch: number
  max_upload_bytes: number
}

export interface Circuit {
  qubits: number
  depth: number
  simulator: string
  encoding: string
  ansatz: string
  measurement: string
  ranges: number[]
  quantum_parameters: number
  classical_parameters: number
  trained: boolean
  diagram: string
  example_angles: number[]
  example_expectations: number[]
}
