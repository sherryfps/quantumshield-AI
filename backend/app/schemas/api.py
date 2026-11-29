from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, create_model, model_validator

from app.core.config import MAX_BATCH
from app.ml.dataset import CATEGORICAL, FEATURES

TextFeature = Annotated[str, Field(strict=True, min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_.-]+$")]
NumberFeature = Annotated[float, Field(strict=True, allow_inf_nan=False, ge=-1e18, le=1e18)]
ModelID = Annotated[str, Field(min_length=3, max_length=112, pattern=r"^[a-z0-9-]+:(logistic|forest|svm|vqc)$")]
Track = Literal["matched", "full"]

class TrafficInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    @model_validator(mode="after")
    def observed_feature(self):
        if all(value is None for value in self.model_dump().values()):
            raise ValueError("Provide at least one observed traffic feature.")
        return self


TrafficFeatures = create_model(
    "TrafficFeatures",
    __base__=TrafficInput,
    **{name: ((TextFeature if name in CATEGORICAL else NumberFeature) | None, ...)
       for name in FEATURES},
)


class RequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PredictionRequest(RequestModel):
    model_id: ModelID
    features: TrafficFeatures | None = None
    replay_index: int | None = Field(default=None, strict=True, ge=0)

    @model_validator(mode="after")
    def source(self):
        if (self.features is None) == (self.replay_index is None):
            raise ValueError("Provide either traffic features or one test record index.")
        return self


class BatchRequest(RequestModel):
    model_id: ModelID
    records: list[TrafficFeatures] = Field(min_length=1, max_length=MAX_BATCH)


class Prediction(BaseModel):
    model_id: str
    algorithm: str
    track: Track
    label: Literal[0, 1]
    classification: Literal["Normal", "Attack"]
    score: float
    score_kind: str
    threshold: float
    inference_ms: float
    timing_scope: Literal["single record", "batch average"]
    imputed_features: list[str]
    replay_index: int | None = None
    ground_truth: int | None = None
    ground_truth_category: str | None = None


class BatchPrediction(BaseModel):
    count: int
    predictions: list[Prediction]


class PartitionSummary(BaseModel):
    file: str
    records: int
    columns: list[str]
    labels: dict[str, int]
    attacks: dict[str, int]
    missing: dict[str, int]
    dtypes: dict[str, str]
    invalid_numeric: dict[str, int]
    infinite_numeric: dict[str, int]
    feature_duplicates: int
    conflicting_label_groups: int
    numeric_summary: dict[str, dict[str, float | None]]
    correlations: dict[str, dict[str, float | None]]
    sha256: str


class DatasetSummary(BaseModel):
    status: Literal["ready", "unavailable"]
    message: str | None = None
    fingerprint: str | None = None
    total_records: int | None = None
    predictors: int | None = None
    ignored_columns: list[str] = Field(default_factory=list)
    feature_description: str | None = None
    training: PartitionSummary | None = None
    testing: PartitionSummary | None = None
    test_overlap_rows: int | None = None
    overlap_method: str | None = None


class AttackSummary(BaseModel):
    training: dict[str, int]
    testing: dict[str, int]


class ReplaySample(BaseModel):
    index: int
    features: TrafficFeatures
    label: Literal[0, 1]
    category: str | None


class ModelSummary(BaseModel):
    id: str
    run_id: str
    name: str
    algorithm: str
    track: Track
    score_kind: str
    evaluated: bool


class BinaryMetrics(BaseModel):
    records: int
    accuracy: float
    precision: float
    recall: float
    f1: float
    balanced_accuracy: float | None
    roc_auc: float | None
    pr_auc: float | None
    average_precision: float | None
    fpr: float | None
    fnr: float | None
    confusion: list[list[int]]
    roc: list[tuple[float, float]] | None = None
    pr: list[tuple[float, float]] | None = None


class ExperimentModel(BaseModel):
    id: str
    algorithm: str
    name: str
    threshold: float
    score_kind: str
    configuration: dict[str, Any]
    training_seconds: float
    inference_ms: float | None = None
    inference_p95_ms: float | None = None
    batch_score_ms_per_record: float | None = None
    validation: BinaryMetrics
    test: BinaryMetrics | None = None
    test_without_training_duplicates: BinaryMetrics | None = None
    history: list[dict[str, float]] | None = None
    errors_by_category: list[dict[str, str | int]] | None = None
    importance: dict[str, Any] | None = None
    epochs: int | None = None
    best_epoch: int | None = None
    peak_quantum_gradient: float | None = None
    quantum_weight_delta: float | None = None
    positive_weight: float | None = None


class Experiment(BaseModel):
    id: str
    created_at: str
    name: str
    track: Track
    dataset_fingerprint: str
    config: dict[str, Any]
    versions: dict[str, str]
    preprocessing_seconds: float
    models: list[ExperimentModel]


class CircuitDescription(BaseModel):
    qubits: int
    depth: int
    simulator: str
    encoding: str
    ansatz: str
    measurement: str
    ranges: list[int]
    quantum_parameters: int
    classical_parameters: int
    trained: bool
    diagram: str
    example_angles: list[float]
    example_expectations: list[float]


class FeatureSchema(BaseModel):
    numeric: list[str]
    categorical: list[str]
    max_batch: int
    max_upload_bytes: int


class Health(BaseModel):
    status: Literal["ok"]
    service: Literal["quantumshield-ai"]
    version: str
