from typing import Any
from pydantic import BaseModel, Field


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: dict[str, Any] = Field(default_factory=dict)


class ErrorResponse(BaseModel):
    error: ErrorDetail


class ClassMetric(BaseModel):
    precision: float
    recall: float
    f1_score: float = Field(alias="f1-score")
    support: int


class ModelOverviewMetric(BaseModel):
    macro_f1: float
    accuracy: float


class Phase2SummaryResponse(BaseModel):
    total_test_beats: int
    total_validation_beats: int
    models: dict[str, ModelOverviewMetric]
    split_records_count: dict[str, int]
    fit_records: list[str]
    validation_records: list[str]
    test_records: list[str]
    class_counts: dict[str, dict[str, int]]
    minority_warnings: list[str]


class ModelComparisonItem(BaseModel):
    split: str
    model: str
    macro_f1: float
    accuracy: float


class ModelComparisonListResponse(BaseModel):
    models: list[str]
    comparisons: list[ModelComparisonItem]


class ModelDetailMetrics(BaseModel):
    macro_f1: float
    accuracy: float
    report: dict[str, Any]
    confusion: list[list[int]]


class ModelDetailResponse(BaseModel):
    model_name: str
    labels: list[str]
    validation: ModelDetailMetrics
    final_test: ModelDetailMetrics


class Phase4ComparisonResponse(BaseModel):
    phase4_results: dict[str, Any]
    comparison: dict[str, Any]


class PredictionRow(BaseModel):
    record: str
    beat_index: int
    true_class: str
    predicted_class: str
    correct: bool


class PredictionsResponse(BaseModel):
    total_matching: int
    total_test_beats: int
    model: str
    limit: int
    offset: int
    available_records: list[str]
    available_classes: list[str]
    rows: list[PredictionRow]


class SampleBeat(BaseModel):
    id: str
    label: str
    record: str
    beat_number: int
    true_class: str
    predicted_class: str
    rr_prev: float
    rr_next: float | None = None
    rr_local: float
    waveform: list[float]


class SamplesResponse(BaseModel):
    samples: list[SampleBeat]
