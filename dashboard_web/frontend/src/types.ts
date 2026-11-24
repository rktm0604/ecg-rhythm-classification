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
