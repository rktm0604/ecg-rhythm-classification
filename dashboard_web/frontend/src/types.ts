export type ViewKey =
  | 'overview'
  | 'models'
  | 'causal'
  | 'predictions'
  | 'analyze'
  | 'upload'
  | 'method';

export interface ViewConfig {
  key: ViewKey;
  label: string;
  badge?: string;
  description: string;
}

export const VIEWS: ViewConfig[] = [
  {
    key: 'overview',
    label: 'Overview',
    description: 'Phase 2 summary, class distributions, and minority-class warnings',
  },
  {
    key: 'models',
    label: 'Model Comparison',
    description: 'DS1 validation vs DS2 test, per-class metrics, confusion matrices',
  },
  {
    key: 'causal',
    label: 'Offline vs Causal',
    badge: 'Phase 4',
    description: 'Phase 2 offline/delayed vs Phase 4 causal-at-R comparison and deltas',
  },
  {
    key: 'predictions',
    label: 'Test Predictions',
    description: 'Filterable saved Phase 2 DS2 test beat prediction explorer',
  },
  {
    key: 'analyze',
    label: 'Check a Heartbeat',
    description: 'Interactive beat analyzer with calibrated probabilities and 3-level risk categorization',
  },
  {
    key: 'upload',
    label: 'Upload ECG (WAV)',
    badge: 'NEW',
    description: '5-step pipeline: intake, spectral gate, R-peak editor, rhythm risk, and clinical guidance',
  },
  {
    key: 'method',
    label: 'Method & Limitations',
    description: 'AAMI mapping, split protocol, window timing, and risk scoring formulation',
  },
];

export interface ModelComparisonItem {
  split: string;
  model: string;
  macro_f1: number;
  accuracy: number;
}

export interface ModelComparisonListResponse {
  models: string[];
  comparisons: ModelComparisonItem[];
}

export interface ClassReportDetail {
  precision: number;
  recall: number;
  'f1-score': number;
  support: number;
}

export interface ModelDetailMetrics {
  macro_f1: number;
  accuracy: number;
  report: Record<string, any>;
  confusion: number[][];
}

export interface ModelDetailResponse {
  model_name: string;
  labels: string[];
  validation: ModelDetailMetrics;
  final_test: ModelDetailMetrics;
}


export interface ModelOverviewMetric {
  macro_f1: number;
  accuracy: number;
}

export interface PredictionRow {
  record: string;
  beat_index: number;
  true_class: string;
  predicted_class: string;
  correct: boolean;
}

export interface PredictionsResponse {
  total_matching: number;
  total_test_beats: number;
  matching_accuracy?: number;
  matching_accuracy_pct?: number;
  matching_correct_count?: number;
  sort_by?: string;
  sort_order?: string;
  model: string;
  limit: number;
  offset: number;
  available_records: string[];
  available_classes: string[];
  rows: PredictionRow[];
}

export interface Phase4PerClassComparison {

  phase2_f1: number;
  phase4_f1: number;
  f1_difference: number;
  phase2_recall: number;
  phase4_recall: number;
  recall_difference: number;
  support_phase2: number;
  support_phase4: number;
}

export interface Phase4ModelComparison {
  phase2_offline_macro_f1: number;
  phase4_causal_macro_f1: number;
  macro_f1_difference_causal_minus_offline: number;
  phase2_offline_accuracy: number;
  phase4_causal_accuracy: number;
  accuracy_difference_causal_minus_offline: number;
  per_class: Record<string, Phase4PerClassComparison>;
}

export interface Phase4ComparisonData {
  phase4_results: Record<string, any>;
  comparison: Record<string, Phase4ModelComparison>;
}

export interface Phase2SummaryData {


  total_test_beats: number;
  total_validation_beats: number;
  models: {
    'Random Forest': ModelOverviewMetric;
    '1D-CNN': ModelOverviewMetric;
    [key: string]: ModelOverviewMetric;
  };
  split_records_count: {
    fit_records: number;
    validation_records: number;
    test_records: number;
  };
  fit_records: string[];
  validation_records: string[];
  test_records: string[];
  class_counts: {
    fit: Record<string, number>;
    validation: Record<string, number>;
    test: Record<string, number>;
    total_corrected: Record<string, number>;
  };
  minority_warnings: string[];
}

export interface SampleBeat {
  id: string;
  label: string;
  record: string;
  beat_number: number;
  true_class: string;
  predicted_class: string;
  model?: string;
  category?: string;
  rr_prev: number;
  rr_next?: number;
  rr_local: number;
  waveform: number[];
}

export interface SamplesResponse {
  samples: SampleBeat[];
}

export interface SignalQualityData {
  quality_score: number;
  is_inconclusive: boolean;
  inconclusive_reason: string;
  f_flat: number;
  f_clip: number;
  f_noise: number;
}

export interface WaveformAnalysisData {
  r_amplitude: number;
  polarity: number;
  baseline: number;
  qrs_duration_ms?: number | null;
  qrs_duration_samples?: number | null;
  qrs_onset_sample?: number | null;
  qrs_offset_sample?: number | null;
  qrs_duration_status?: string | null;
  qrs_fwhm_ms?: number | null;
  qrs_fwhm_samples?: number | null;
  qrs_fwhm_left_sample?: number | null;
  qrs_fwhm_right_sample?: number | null;
  qrs_width_ms: number;
  qrs_method: string;
  area_asymmetry?: number | null;
  area_asymmetry_status?: string | null;
  hr_prev_bpm: number;
  hr_next_bpm?: number;
  prematurity_index: number;
  pause_ratio_PR?: number | null;
  pair_sum_ratio_SR?: number | null;
  pause_pattern_label?: string | null;
  irregularity_I?: number | null;
  compensatory_pause_ratio?: number;
  cpr_note?: string;
  quality: SignalQualityData;
}

export interface RiskComponentsData {
  model_severity_A: number;
  rhythm_irregularity_I: number;
  morphology_deviation_M: number;
  weights: {
    severity: number;
    irregularity: number;
    morphology: number;
  };
  robust_z_scores: Record<string, number>;
}

export interface RiskData {
  risk_score: number;
  risk_level: 'LOW' | 'MODERATE' | 'HIGH' | 'INCONCLUSIVE';
  level_text: string;
  level_icon: string;
  threshold_label: string;
  confidence_score: number;
  confidence_level: string;
  interpretation_note: string;
  components: RiskComponentsData;
}

export interface ModelReliabilityData {
  predicted_class: string;
  ds2_precision: number;
  ds2_recall: number;
  ds2_f_recall: number;
  ds2_q_recall: number;
  low_recall_warning?: string | null;
}

export interface SequenceSummaryData {
  total_beats: number;
  class_counts: Record<string, number>;
  ectopic_count: number;
  ectopic_burden_pct: number;
  wilson_ci_95: [number, number];
  mean_hr_bpm: number;
  sdnn_ms?: number;
  rmssd_ms?: number;
  pnn50_pct?: number;
}

export interface AnalyzeResponse {
  model_name: string;
  experiment: string;
  predicted_class: string;
  probabilities: Record<string, number>;
  normalized_entropy: number;
  normalized_waveform: number[];
  waveform_analysis: WaveformAnalysisData;
  risk: RiskData;
  model_reliability: ModelReliabilityData;
  sequence_summary?: SequenceSummaryData | null;
}

export interface EcgLikenessMetrics {
  passed: boolean;
  failed_checks: string[];
  band_energy_ratio: number;
  zero_crossing_rate: number;
  detected_peak_count: number;
  median_peak_interval_samples?: number | null;
  flatline_fraction?: number;
  clipping_fraction?: number;
  details: string;
}

export interface WavDecodeResponse {
  valid: boolean;
  filename: string;
  original_sample_rate: number;
  header_sample_rate?: number | null;
  target_sample_rate: number;
  original_duration_seconds: number;
  channels: number;
  selected_channel: number;
  bit_depth?: number;
  polarity_inverted?: boolean;
  suggested_invert_polarity?: boolean;
  num_samples_original: number;
  num_samples_resampled: number;
  ecg_likeness: EcgLikenessMetrics;
  resampled_signal: number[];
}

export interface EcgBeatItem {
  beat_index: number;
  r_peak_sample: number;
  time_seconds: number;
  rr_prev: number;
  rr_next?: number | null;
  rr_local: number;
  predicted_class: string;
  probabilities: Record<string, number>;
  confidence: number;
  certainty?: number;
  certainty_label?: string;
  predicted_class_probability?: number;
  risk_score: number;
  risk_level: string;
  qrs_duration_ms?: number | null;
  qrs_robust_z?: number | null;
  qrs_reference_median?: number | null;
  qrs_reference_iqr?: number | null;
  morphology_score?: number | null;
  fwhm_ms?: number | null;
  waveform?: number[];
  r_peak_offset?: number;
  qrs_onset_sample?: number | null;
  qrs_offset_sample?: number | null;
  risk_components?: Record<string, any>;
  signal_quality_details?: Record<string, any>;
  rhythm_metrics?: Record<string, any>;
  model_reliability?: Record<string, any>;
}

export interface RhythmSummary {
  total_beats: number;
  total_detected_peaks?: number;
  analysed_beats?: number;
  edge_skipped_count?: number;
  edge_skipped_reason?: string;
  mean_hr_bpm: number;
  min_hr_bpm: number;
  max_hr_bpm: number;
  class_counts: Record<string, number>;
  burden_percentages: Record<string, number>;
  burden_intervals?: Record<string, [number, number]>;
  recording_level?: string;
  recording_level_score?: number;
  highest_beat_level?: string;
  highest_beat_score?: number;
  max_risk_level: string;
  max_risk_score: number;
  pause_count: number;
  duration_seconds: number;
  recording_quality?: number;
}

export interface LadderStep {
  index: number;
  label: string;
}

export interface RecommendationCard {
  id: string;
  kind: string; // 'urgent_symptom' | 'nonurgent_symptom' | 'tier' | 'notice'
  severity: string; // 'info' | 'warning' | 'urgent' | 'critical'
  title: string;
  body: string;
  bullets?: string[];
  rule_ids?: string[];
}

export interface RuleTraceItem {
  rule_id: string;
  expression: string;
  values: Record<string, any>;
  passed: boolean;
}

export interface RecommendationResponse {
  version: string;
  tier_id: string;
  tier_title: string;
  next_step: LadderStep;
  urgent: boolean;
  cards: RecommendationCard[];
  cannot_tell: string[];
  rule_trace: RuleTraceItem[];
  numbers: Record<string, any>;
  // Optional backward compatibility
  triage_tier?: string;
  title?: string;
  urgency_level?: string;
  primary_action?: string;
  recommended_timeframe?: string;
  clinical_rationale?: string[];
  technical_notes?: string[];
  symptom_escalation_applied?: boolean;
  symptoms_reported?: string[];
  disclaimer?: string;
}

export interface EcgAnalyzeResponse {
  filename: string;
  duration_seconds: number;
  sample_rate: number;
  total_samples: number;
  model_name: string;
  timeline_mode: string;
  rhythm_summary: RhythmSummary;
  beats: EcgBeatItem[];
  signal_samples: number[];
  recommendation?: RecommendationResponse | null;
  stage_log?: string[];
}

export interface DemoWavInfo {
  id: string;
  record: string;
  label: string;
  description: string;
}


