import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

export const mockSummaryData = {
  total_test_beats: 45673,
  total_validation_beats: 11731,
  models: {
    'Random Forest': {
      macro_f1: 0.386,
      accuracy: 0.9444,
    },
    '1D-CNN': {
      macro_f1: 0.2855,
      accuracy: 0.7335,
    },
  },
  split_records_count: {
    fit_records: 18,
    validation_records: 5,
    test_records: 20,
  },
  fit_records: ['106', '108', '109', '112', '114', '115', '116', '121', '122', '124', '201', '203', '207', '209', '215', '220', '223', '230'],
  validation_records: ['101', '118', '119', '205', '208'],
  test_records: ['100', '103', '105', '111', '113', '117', '123', '200', '210', '212', '213', '214', '219', '221', '222', '228', '231', '232', '233', '234'],
  class_counts: {
    fit: { N: 37966, S: 840, V: 2266, F: 31, Q: 4 },
    validation: { N: 9717, S: 104, V: 1523, F: 383, Q: 4 },
    test: { N: 40300, S: 1780, V: 3199, F: 387, Q: 7 },
    total_corrected: { N: 87983, S: 2724, V: 6988, F: 801, Q: 15 },
  },
  minority_warnings: [
    'Minority-class performance is limited in DS2: F support is 387 and Q support is 7.',
    'Random Forest achieved 0.00 recall for both F and Q; 1D-CNN achieved 0.00 recall for Q.',
    'High overall accuracy (RF 94.44%) is dominated by majority class N (40,300 beats, 88.24% of test set).',
  ],
};

export const mockModelsList = {
  models: ['Random Forest', '1D-CNN', 'Majority baseline', 'RR-only Logistic Regression'],
  comparisons: [
    { split: 'DS1 validation', model: 'Random Forest', macro_f1: 0.3992, accuracy: 0.9558 },
    { split: 'DS1 validation', model: '1D-CNN', macro_f1: 0.3717, accuracy: 0.7516 },
    { split: 'DS1 validation', model: 'Majority baseline', macro_f1: 0.1812, accuracy: 0.8283 },
    { split: 'DS1 validation', model: 'RR-only Logistic Regression', macro_f1: 0.2739, accuracy: 0.5017 },
    { split: 'DS2 final test', model: 'Random Forest', macro_f1: 0.386, accuracy: 0.9444 },
    { split: 'DS2 final test', model: '1D-CNN', macro_f1: 0.2855, accuracy: 0.7335 },
    { split: 'DS2 final test', model: 'Majority baseline', macro_f1: 0.1875, accuracy: 0.8824 },
    { split: 'DS2 final test', model: 'RR-only Logistic Regression', macro_f1: 0.2588, accuracy: 0.467 },
  ],
};

export const mockModelDetailRF = {
  model_name: 'Random Forest',
  labels: ['N', 'S', 'V', 'F', 'Q'],
  validation: {
    macro_f1: 0.3992,
    accuracy: 0.9558,
    report: {
      N: { precision: 0.965, recall: 0.991, 'f1-score': 0.978, support: 9717 },
      S: { precision: 0.652, recall: 0.144, 'f1-score': 0.236, support: 104 },
      V: { precision: 0.893, recall: 0.861, 'f1-score': 0.877, support: 1523 },
      F: { precision: 0.0, recall: 0.0, 'f1-score': 0.0, support: 383 },
      Q: { precision: 0.0, recall: 0.0, 'f1-score': 0.0, support: 4 },
      'macro avg': { precision: 0.502, recall: 0.399, 'f1-score': 0.418, support: 11731 },
    },
    confusion: [
      [9630, 8, 79, 0, 0],
      [89, 15, 0, 0, 0],
      [205, 0, 1318, 0, 0],
      [383, 0, 0, 0, 0],
      [4, 0, 0, 0, 0],
    ],
  },
  final_test: {
    macro_f1: 0.386,
    accuracy: 0.9444,
    report: {
      N: { precision: 0.958, recall: 0.996, 'f1-score': 0.977, support: 40300 },
      S: { precision: 0.551, recall: 0.058, 'f1-score': 0.105, support: 1780 },
      V: { precision: 0.799, recall: 0.903, 'f1-score': 0.848, support: 3199 },
      F: { precision: 0.0, recall: 0.0, 'f1-score': 0.0, support: 387 },
      Q: { precision: 0.0, recall: 0.0, 'f1-score': 0.0, support: 7 },
      'macro avg': { precision: 0.4616, recall: 0.3914, 'f1-score': 0.386, support: 45673 },
    },
    confusion: [
      [40143, 79, 78, 0, 0],
      [1041, 103, 636, 0, 0],
      [306, 5, 2888, 0, 0],
      [378, 0, 9, 0, 0],
      [6, 0, 1, 0, 0],
    ],
  },
};

export const mockPredictionsRF = {
  model: 'Random Forest',
  total_matching: 45673,
  total_test_beats: 45673,
  limit: 1000,
  offset: 0,
  available_records: ['100', '103', '105', '111', '113', '117', '123', '200', '210', '212', '213', '214', '219', '221', '222', '228', '231', '232', '233', '234'],
  available_classes: ['N', 'S', 'V', 'F', 'Q'],
  rows: [
    { record: '100', beat_index: 1, true_class: 'N', predicted_class: 'N', correct: true },
    { record: '100', beat_index: 2, true_class: 'N', predicted_class: 'N', correct: true },
  ],
};

export const mockSamples = {
  samples: [
    {
      id: 'sample-normal-213',
      label: 'Sample Normal Beat (Record 213, Beat 595)',
      record: '213',
      beat_number: 595,
      true_class: 'N',
      predicted_class: 'N',
      rr_prev: 288.0,
      rr_next: 290.0,
      rr_local: 289.0,
      waveform: Array(200).fill(0.1),
    },
  ],
};

export const mockAnalyzeResponse = {
  model_name: 'Random Forest',
  experiment: 'phase2_offline',
  predicted_class: 'N',
  probabilities: { N: 0.95, S: 0.02, V: 0.02, F: 0.005, Q: 0.005 },
  normalized_entropy: 0.12,
  normalized_waveform: Array(200).fill(0.1),
  waveform_analysis: {
    r_amplitude: 1.85,
    polarity: 1,
    baseline: 0.02,
    qrs_width_ms: 78.4,
    qrs_method: 'half_amplitude_width',
    area_asymmetry: 0.12,
    hr_prev_bpm: 75.0,
    hr_next_bpm: 74.5,
    prematurity_index: 0.99,
    compensatory_pause_ratio: 1.01,
    cpr_note: 'Normal sinus cadence (no pause)',
    quality: {
      quality_score: 0.92,
      is_inconclusive: false,
      inconclusive_reason: '',
      f_flat: 0.0,
      f_clip: 0.0,
      f_noise: 0.04,
    },
  },
  risk: {
    risk_score: 12.4,
    risk_level: 'LOW',
    level_text: 'LOW RISK',
    level_icon: 'CheckCircle',
    threshold_label: 'Composite score < 30',
    confidence_score: 0.81,
    confidence_level: 'High Confidence',
    interpretation_note: 'Normal sinus rhythm waveform characteristics within expected baseline tolerances.',
    components: {
      model_severity_A: 0.03,
      rhythm_irregularity_I: 0.05,
      morphology_deviation_M: 0.10,
      weights: { severity: 0.60, irregularity: 0.25, morphology: 0.15 },
      robust_z_scores: { z_amp: 0.2, z_width: 0.1, z_asym: 0.15 },
    },
  },
  model_reliability: {
    predicted_class: 'N',
    ds2_precision: 0.958,
    ds2_recall: 0.996,
    ds2_f_recall: 0.0,
    ds2_q_recall: 0.0,
    low_recall_warning: null,
  },
};

export const mockPhase4Comparison = {
  phase4_results: {
    final_test: {
      'Random Forest': { macro_f1: 0.3784, accuracy: 0.9326 },
      '1D-CNN': { macro_f1: 0.346, accuracy: 0.8088 },
    },
  },
  comparison: {
    'Random Forest': {
      phase2_offline_macro_f1: 0.386,
      phase4_causal_macro_f1: 0.3784,
      macro_f1_difference_causal_minus_offline: -0.0076,
      phase2_offline_accuracy: 0.9444,
      phase4_causal_accuracy: 0.9326,
      accuracy_difference_causal_minus_offline: -0.0118,
      per_class: {
        N: { phase2_f1: 0.977, phase4_f1: 0.9644, f1_difference: -0.0126, phase2_recall: 0.9961, phase4_recall: 0.9926, recall_difference: -0.0035, support_phase2: 40300, support_phase4: 40319 },
        S: { phase2_f1: 0.1047, phase4_f1: 0.0903, f1_difference: -0.0144, phase2_recall: 0.0579, phase4_recall: 0.0511, recall_difference: -0.0068, support_phase2: 1780, support_phase4: 1781 },
        V: { phase2_f1: 0.848, phase4_f1: 0.8375, f1_difference: -0.0105, phase2_recall: 0.9028, phase4_recall: 0.7827, recall_difference: -0.1201, support_phase2: 3199, support_phase4: 3199 },
        F: { phase2_f1: 0.0, phase4_f1: 0.0, f1_difference: 0.0, phase2_recall: 0.0, phase4_recall: 0.0, recall_difference: 0.0, support_phase2: 387, support_phase4: 387 },
        Q: { phase2_f1: 0.0, phase4_f1: 0.0, f1_difference: 0.0, phase2_recall: 0.0, phase4_recall: 0.0, recall_difference: 0.0, support_phase2: 7, support_phase4: 7 },
      },
    },
    '1D-CNN': {
      phase2_offline_macro_f1: 0.2855,
      phase4_causal_macro_f1: 0.346,
      macro_f1_difference_causal_minus_offline: 0.0605,
      phase2_offline_accuracy: 0.7335,
      phase4_causal_accuracy: 0.8088,
      accuracy_difference_causal_minus_offline: 0.0753,
      per_class: {
        N: { phase2_f1: 0.8463, phase4_f1: 0.8945, f1_difference: 0.0482, phase2_recall: 0.7626, phase4_recall: 0.8282, recall_difference: 0.0656, support_phase2: 40300, support_phase4: 40319 },
        S: { phase2_f1: 0.0458, phase4_f1: 0.3064, f1_difference: 0.2606, phase2_recall: 0.0539, phase4_recall: 0.4222, recall_difference: 0.3683, support_phase2: 1780, support_phase4: 1781 },
        V: { phase2_f1: 0.5244, phase4_f1: 0.5252, f1_difference: 0.0008, phase2_recall: 0.8274, phase4_recall: 0.8784, recall_difference: 0.051, support_phase2: 3199, support_phase4: 3199 },
        F: { phase2_f1: 0.011, phase4_f1: 0.0037, f1_difference: -0.0073, phase2_recall: 0.062, phase4_recall: 0.0052, recall_difference: -0.0568, support_phase2: 387, support_phase4: 387 },
        Q: { phase2_f1: 0.0, phase4_f1: 0.0, f1_difference: 0.0, phase2_recall: 0.0, phase4_recall: 0.0, recall_difference: 0.0, support_phase2: 7, support_phase4: 7 },
      },
    },
  },
};

describe('App Shell, Navigation, and Disclaimer Tests', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.includes('/api/samples')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockSamples,
          });
        }
        if (url.includes('/api/analyze')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockAnalyzeResponse,
          });
        }
        if (url.includes('/api/phase4/comparison')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockPhase4Comparison,
          });
        }
        if (url.includes('/api/phase2/predictions')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockPredictionsRF,
          });
        }
        if (url.includes('/api/phase2/summary')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockSummaryData,
          });
        }

        if (url.includes('/api/phase2/models/')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockModelDetailRF,
          });
        }
        if (url.includes('/api/phase2/models')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockModelsList,
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
            status: 'healthy',
            service: 'ecg-rhythm-dashboard-backend',
            version: '1.0.0',
            phase2_artifacts_present: true,
            phase4_artifacts_present: true,
          }),
        });
      })
    );
  });



  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the TopBar with application title and subtitle', async () => {
    render(<App />);
    expect(screen.getByText('ECG Rhythm Classification')).toBeInTheDocument();
    expect(
      screen.getByText(/Semester 5 Software Engineering · Five-Class AAMI/i)
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Artifacts Ready')).toBeInTheDocument();
    });
  });

  it('renders the mandatory persistent disclaimer on the screen', async () => {
    render(<App />);
    const disclaimer = screen.getByRole('alert');
    expect(disclaimer).toBeInTheDocument();
    expect(disclaimer).toHaveTextContent(
      'Academic prototype only. Not a medical device. Not for diagnosis or treatment.'
    );
    await waitFor(() => {
      expect(screen.getByText('Artifacts Ready')).toBeInTheDocument();
    });
  });

  it('renders all 7 views in navigation and allows switching views', async () => {
    render(<App />);

    // Check all 7 view buttons are present
    const overviewBtn = screen.getByRole('button', { name: /overview/i });
    const modelsBtn = screen.getByRole('button', { name: /model comparison/i });
    const causalBtn = screen.getByRole('button', { name: /offline vs causal/i });
    const predictionsBtn = screen.getByRole('button', { name: /test predictions/i });
    const analyzeBtn = screen.getByRole('button', { name: /check a heartbeat/i });
    const uploadBtn = screen.getByRole('button', { name: /upload ecg \(wav\)/i });
    const methodBtn = screen.getByRole('button', { name: /method & limitations/i });

    expect(overviewBtn).toBeInTheDocument();
    expect(modelsBtn).toBeInTheDocument();
    expect(causalBtn).toBeInTheDocument();
    expect(predictionsBtn).toBeInTheDocument();
    expect(analyzeBtn).toBeInTheDocument();
    expect(uploadBtn).toBeInTheDocument();
    expect(methodBtn).toBeInTheDocument();

    // Default view is Overview
    expect(screen.getByRole('heading', { level: 2, name: 'Overview' })).toBeInTheDocument();

    // Switch to Model Comparison
    fireEvent.click(modelsBtn);
    expect(screen.getByRole('heading', { level: 2, name: 'Model Comparison' })).toBeInTheDocument();

    // Switch to Test Predictions
    fireEvent.click(predictionsBtn);
    expect(screen.getByRole('heading', { level: 2, name: 'Test Predictions' })).toBeInTheDocument();

    // Switch to Check a Heartbeat
    fireEvent.click(analyzeBtn);
    expect(screen.getByRole('heading', { level: 2, name: 'Check a Heartbeat' })).toBeInTheDocument();

    // Switch to Upload ECG (WAV)
    fireEvent.click(uploadBtn);
    expect(screen.getByRole('heading', { level: 2, name: /upload ecg \(wav\) pipeline/i })).toBeInTheDocument();

    // Switch to Offline vs Causal
    fireEvent.click(causalBtn);
    expect(screen.getByRole('heading', { level: 2, name: 'Offline vs Causal' })).toBeInTheDocument();

    // Switch to Method & Limitations
    fireEvent.click(methodBtn);
    expect(screen.getByRole('heading', { level: 2, name: 'Method & Limitations' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Artifacts Ready')).toBeInTheDocument();
    });
  });

  it('fetches backend health status and updates status badge', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Artifacts Ready')).toBeInTheDocument();
    });
  });

  it('toggles mobile menu drawer on hamburger click', async () => {
    render(<App />);
    const toggleBtn = screen.getByLabelText('Toggle navigation menu');
    expect(toggleBtn).toBeInTheDocument();

    // Click toggle to open drawer
    fireEvent.click(toggleBtn);
    expect(screen.getByText('Navigation')).toBeInTheDocument();

    // Close button inside drawer
    const closeBtn = screen.getByLabelText('Close navigation menu');
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(screen.getByText('Artifacts Ready')).toBeInTheDocument();
    });
  });
});
