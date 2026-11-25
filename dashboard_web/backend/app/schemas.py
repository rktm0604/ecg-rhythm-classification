from typing import Any, Literal, Optional, Union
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
    matching_accuracy: float = 0.0
    matching_accuracy_pct: float = 0.0
    matching_correct_count: int = 0
    sort_by: str = "record"
    sort_order: str = "asc"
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
    model: Optional[str] = None
    category: Optional[str] = None
    rr_prev: float
    rr_next: float | None = None
    rr_local: float
    waveform: list[float]


class SamplesResponse(BaseModel):
    samples: list[SampleBeat]


# Phase 4 Signal & Risk Models
class SignalQualityData(BaseModel):
    quality_score: float
    is_inconclusive: bool
    inconclusive_reason: str
    f_flat: float
    f_clip: float
    f_noise: float


class WaveformAnalysisData(BaseModel):
    r_amplitude: float
    polarity: int
    baseline: float
    qrs_duration_ms: Optional[float] = None
    qrs_duration_samples: Optional[float] = None
    qrs_onset_sample: Optional[float] = None
    qrs_offset_sample: Optional[float] = None
    qrs_duration_status: Optional[str] = None
    qrs_fwhm_ms: Optional[float] = None
    qrs_fwhm_samples: Optional[float] = None
    qrs_fwhm_left_sample: Optional[float] = None
    qrs_fwhm_right_sample: Optional[float] = None
    qrs_width_ms: float
    qrs_method: str
    area_asymmetry: Optional[float] = None
    area_asymmetry_status: Optional[str] = None
    hr_prev_bpm: float
    hr_next_bpm: Optional[float] = None
    prematurity_index: float
    pause_ratio_PR: Optional[float] = None
    pair_sum_ratio_SR: Optional[float] = None
    pause_pattern_label: Optional[str] = None
    irregularity_I: Optional[float] = None
    compensatory_pause_ratio: Optional[float] = None
    cpr_note: str
    quality: SignalQualityData


class RiskComponentsData(BaseModel):
    model_severity_A: float
    rhythm_irregularity_I: float
    morphology_deviation_M: float
    weights: dict[str, float]
    robust_z_scores: dict[str, float]


class RiskData(BaseModel):
    risk_score: float
    risk_level: str
    level_text: str
    level_icon: str
    threshold_label: str
    confidence_score: float
    confidence_level: str
    interpretation_note: str
    components: RiskComponentsData


class ModelReliabilityData(BaseModel):
    predicted_class: str
    ds2_precision: float
    ds2_recall: float
    ds2_f_recall: float
    ds2_q_recall: float
    low_recall_warning: Optional[str] = None


class SequenceSummaryData(BaseModel):
    total_beats: int
    ectopic_count: int
    ectopic_burden: float
    class_proportions_with_wilson_95: dict[str, Any]
    hrv_metrics: dict[str, float]
    p90_risk_score: float
    sequence_risk_level: str
    disclaimer: str


class BeatInput(BaseModel):
    waveform: list[float] = Field(..., description="ECG waveform window of 200 samples")
    rr_prev: float = Field(..., description="Preceding RR interval in samples (> 0)")
    rr_next: Optional[float] = Field(None, description="Following RR interval in samples")
    rr_local: Optional[float] = Field(None, description="Local average RR interval in samples")


class AnalyzeRequest(BaseModel):
    model: Literal["Random Forest", "1D-CNN"] = Field("Random Forest", description="Model architecture")
    experiment: Literal["phase2_offline", "phase4_causal"] = Field(
        "phase2_offline", description="Prediction timeline mode"
    )
    waveform: Optional[list[float]] = Field(None, description="ECG waveform window of 200 samples")
    rr_prev: Optional[float] = Field(None, description="Preceding RR interval in samples (> 0)")
    rr_next: Optional[float] = Field(None, description="Following RR interval in samples (> 0 for Phase 2)")
    rr_local: Optional[float] = Field(None, description="Local average RR interval in samples")
    sequence: Optional[list[BeatInput]] = Field(
        None, description="Optional sequence of up to 50 consecutive beats for burden analysis"
    )


class AnalyzeResponse(BaseModel):
    model_name: str
    experiment: str
    predicted_class: str
    probabilities: dict[str, float]
    normalized_entropy: float
    normalized_waveform: list[float]
    waveform_analysis: WaveformAnalysisData
    risk: RiskData
    model_reliability: ModelReliabilityData
    sequence_summary: Optional[SequenceSummaryData] = None


class EcgLikenessMetrics(BaseModel):
    passed: bool
    failed_checks: list[str]
    band_energy_ratio: float
    zero_crossing_rate: float
    detected_peak_count: int
    median_peak_interval_samples: Optional[float] = None
    flatline_fraction: float = 0.0
    clipping_fraction: float = 0.0
    details: str


class WavDecodeResponse(BaseModel):
    valid: bool
    filename: str
    original_sample_rate: int
    header_sample_rate: Optional[int] = None
    target_sample_rate: int
    original_duration_seconds: float
    channels: int
    selected_channel: int
    bit_depth: int = 16
    polarity_inverted: bool = False
    suggested_invert_polarity: bool = False
    num_samples_original: int
    num_samples_resampled: int
    ecg_likeness: EcgLikenessMetrics
    resampled_signal: list[float]


class EcgBeatItem(BaseModel):
    beat_index: int
    r_peak_sample: int
    time_seconds: float
    rr_prev: float
    rr_next: Optional[float] = None
    rr_local: float
    predicted_class: str
    probabilities: dict[str, float]
    confidence: float
    certainty: float = 0.0
    certainty_label: str = "Low"
    predicted_class_probability: float = 0.0
    risk_score: float
    risk_level: str
    qrs_duration_ms: Optional[float] = None
    qrs_robust_z: Optional[float] = None
    qrs_reference_median: Optional[float] = None
    qrs_reference_iqr: Optional[float] = None
    morphology_score: Optional[float] = None
    fwhm_ms: Optional[float] = None
    waveform: list[float] = Field(default_factory=list)
    r_peak_offset: int = 90
    qrs_onset_sample: Optional[int] = None
    qrs_offset_sample: Optional[int] = None
    risk_components: dict[str, Any] = Field(default_factory=dict)
    signal_quality_details: dict[str, Any] = Field(default_factory=dict)
    rhythm_metrics: dict[str, Any] = Field(default_factory=dict)
    model_reliability: dict[str, Any] = Field(default_factory=dict)


class RhythmSummary(BaseModel):
    total_beats: int
    total_detected_peaks: int = 0
    analysed_beats: int = 0
    edge_skipped_count: int = 0
    edge_skipped_reason: str = ""
    mean_hr_bpm: float
    min_hr_bpm: float
    max_hr_bpm: float
    class_counts: dict[str, int]
    burden_percentages: dict[str, float]
    burden_intervals: dict[str, list[float]] = Field(default_factory=dict)
    recording_level: str = "LOW"
    recording_level_score: float = 0.0
    highest_beat_level: str = "LOW"
    highest_beat_score: float = 0.0
    max_risk_level: str
    max_risk_score: float
    pause_count: int
    duration_seconds: float
    recording_quality: float = 1.0


class LadderStep(BaseModel):
    index: int
    label: str


class RecommendationCard(BaseModel):
    id: str
    kind: str  # "urgent_symptom" | "nonurgent_symptom" | "tier" | "notice"
    severity: str  # "info" | "warning" | "urgent" | "critical"
    title: str
    body: str
    bullets: list[str] = Field(default_factory=list)
    rule_ids: list[str] = Field(default_factory=list)


class RuleTraceItem(BaseModel):
    rule_id: str
    expression: str
    values: dict[str, Any]
    passed: bool


class RecommendationResponse(BaseModel):
    version: str = "2.0.0"
    tier_id: str
    tier_title: str
    next_step: LadderStep
    urgent: bool
    cards: list[RecommendationCard]
    cannot_tell: list[str]
    rule_trace: list[RuleTraceItem]
    numbers: dict[str, Any]

    # Backward compatibility fields
    triage_tier: Optional[str] = None
    title: Optional[str] = None
    urgency_level: Optional[str] = None
    primary_action: Optional[str] = None
    recommended_timeframe: Optional[str] = None
    clinical_rationale: list[str] = Field(default_factory=list)
    technical_notes: list[str] = Field(default_factory=list)
    symptom_escalation_applied: bool = False
    symptoms_reported: list[str] = Field(default_factory=list)
    disclaimer: Optional[str] = None


class SymptomInput(BaseModel):
    urgent: list[str] = Field(default_factory=list)
    nonurgent: list[str] = Field(default_factory=list)


class RecommendationRequest(BaseModel):
    summary: Optional[RhythmSummary] = None
    rhythm_summary: Optional[RhythmSummary] = None  # for backwards compatibility
    symptoms: Union[SymptomInput, list[str]] = Field(default_factory=SymptomInput)
    beats: Optional[list[EcgBeatItem]] = None
    signal_quality: Optional[float] = None
    model_name: Optional[str] = None


class EcgAnalyzeResponse(BaseModel):
    filename: str
    duration_seconds: float
    sample_rate: int
    total_samples: int
    model_name: str
    timeline_mode: str
    rhythm_summary: RhythmSummary
    beats: list[EcgBeatItem]
    signal_samples: list[float]
    recommendation: Optional[RecommendationResponse] = None
    stage_log: list[str] = Field(default_factory=list)



