export type ViewKey =
  | 'overview'
  | 'models'
  | 'causal'
  | 'predictions'
  | 'analyze'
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
    badge: 'New',
    description: 'Interactive beat analyzer with calibrated probabilities and 3-level risk categorization',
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

