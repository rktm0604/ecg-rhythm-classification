import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { OverviewView } from './OverviewView';
import { ModelComparisonView } from './ModelComparisonView';
import { OfflineVsCausalView } from './OfflineVsCausalView';
import { TestPredictionsView } from './TestPredictionsView';
import { CheckHeartbeatView } from './CheckHeartbeatView';
import { UploadEcgView } from './UploadEcgView';
import { MethodLimitationsView } from './MethodLimitationsView';

// Mock ResizeObserver for recharts
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const mockSummary = {
  total_test_beats: 45673,
  total_validation_beats: 11731,
  models: {
    'Random Forest': {
      macro_f1: 0.385958,
      accuracy: 0.944409,
    },
    '1D-CNN': {
      macro_f1: 0.285512,
      accuracy: 0.733497,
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

const mockModelsList = {
  models: ['Random Forest', '1D-CNN', 'Majority baseline', 'RR-only Logistic Regression'],
  comparisons: [
    { split: 'DS1 validation', model: 'Random Forest', macro_f1: 0.3992, accuracy: 0.9558 },
    { split: 'DS2 final test', model: 'Random Forest', macro_f1: 0.386, accuracy: 0.9444 },
  ],
};

const mockModelDetail = {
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
      [40135, 12, 153, 0, 0],
      [1450, 103, 227, 0, 0],
      [300, 10, 2889, 0, 0],
      [387, 0, 0, 0, 0],
      [7, 0, 0, 0, 0],
    ],
  },
};

const mockPredictions = {
  model: 'Random Forest',
  total_matching: 45673,
  total_test_beats: 45673,
  limit: 1000,
  offset: 0,
  available_records: [
    '100', '103', '105', '111', '113', '117', '123', '200', '210', '212',
    '213', '214', '219', '221', '222', '228', '231', '232', '233', '234',
  ],
  available_classes: ['N', 'S', 'V', 'F', 'Q'],
  rows: [
    { record: '100', beat_index: 0, true_class: 'N', predicted_class: 'N', correct: true },
  ],
};

const mockSamples = {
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
      waveform: Array(200).fill(0.12),
    },
  ],
};

const mockAnalyze = {
  model_name: 'Random Forest',
  experiment: 'phase2_offline',
  predicted_class: 'N',
  probabilities: { N: 0.96, S: 0.02, V: 0.01, F: 0.01, Q: 0.0 },
  normalized_entropy: 0.12,
  risk: {
    risk_score: 12.5,
    risk_level: 'LOW',
    level_text: 'LOW Risk',
    confidence_score: 0.92,
    confidence_level: 'HIGH',
    components: {
      model_severity_A: 0.03,
      rhythm_irregularity_I: 0.05,
      morphology_deviation_M: 0.1,
    },
    interpretation_note: 'Screening level low.',
  },
  waveform_analysis: {
    qrs_width_ms: 78.0,
    r_amplitude: 1.2,
    area_asymmetry: 0.04,
    prematurity_index: 1.0,
    compensatory_pause_ratio: 1.0,
    quality: {
      quality_score: 0.95,
      quality_level: 'ACCEPTABLE',
      f_flat: 0.0,
      f_clip: 0.0,
      f_noise: 0.05,
      is_acceptable: true,
    },
  },
};

const mockPhase4ComparisonData = {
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
        N: {
          phase2_f1: 0.977,
          phase4_f1: 0.9644,
          f1_difference: -0.0126,
          phase2_recall: 0.9961,
          phase4_recall: 0.9926,
          recall_difference: -0.0035,
          support_phase2: 40300,
          support_phase4: 40319,
        },
      },
    },
    '1D-CNN': {
      phase2_offline_macro_f1: 0.2855,
      phase4_causal_macro_f1: 0.346,
      macro_f1_difference_causal_minus_offline: 0.0605,
      phase2_offline_accuracy: 0.7335,
      phase4_causal_accuracy: 0.8088,
      accuracy_difference_causal_minus_offline: 0.0753,
      per_class: {},
    },
  },
  timing_metrics: {
    phase2_offline_latency_ms: 302.8,
    phase4_causal_latency_ms: 0.0,
    latency_reduction_ms: 302.8,
  },
  notice: {
    total_beats_offline: 45673,
    total_beats_causal: 45693,
    delta_beats: 20,
    delta_n: 19,
    delta_s: 1,
    cause: 'Window boundary differences between offline [R-90..R+109] and causal [R-199..R]',
  },
};

beforeEach(() => {
  vi.resetAllMocks();

  vi.stubGlobal('fetch', vi.fn((url: string) => {
    if (url.includes('/api/phase2/summary')) {
      return Promise.resolve({ ok: true, json: async () => mockSummary } as Response);
    }
    if (url.includes('/api/phase2/models/')) {
      return Promise.resolve({ ok: true, json: async () => mockModelDetail } as Response);
    }
    if (url.includes('/api/phase2/models')) {
      return Promise.resolve({ ok: true, json: async () => mockModelsList } as Response);
    }
    if (url.includes('/api/phase4/comparison')) {
      return Promise.resolve({ ok: true, json: async () => mockPhase4ComparisonData } as Response);
    }
    if (url.includes('/api/phase2/predictions')) {
      return Promise.resolve({ ok: true, json: async () => mockPredictions } as Response);
    }
    if (url.includes('/api/samples')) {
      return Promise.resolve({ ok: true, json: async () => mockSamples } as Response);
    }
    if (url.includes('/api/analyze')) {
      return Promise.resolve({ ok: true, json: async () => mockAnalyze } as Response);
    }
    if (url.includes('/api/wav/demo/list')) {
      return Promise.resolve({ ok: true, json: async () => [] } as Response);
    }
    return Promise.resolve({ ok: true, json: async () => ({}) } as Response);
  }));
});

describe('CR-04, CR-05, CR-19: DOM Text Sanity across all Views', () => {
  const views = [
    { name: 'OverviewView', component: <OverviewView /> },
    { name: 'ModelComparisonView', component: <ModelComparisonView /> },
    { name: 'OfflineVsCausalView', component: <OfflineVsCausalView /> },
    { name: 'TestPredictionsView', component: <TestPredictionsView /> },
    { name: 'CheckHeartbeatView', component: <CheckHeartbeatView /> },
    { name: 'UploadEcgView', component: <UploadEcgView /> },
    { name: 'MethodLimitationsView', component: <MethodLimitationsView /> },
  ];

  for (const { name, component } of views) {
    it(`${name} contains no raw LaTeX delimiters ($ or \\) in rendered text`, async () => {
      const { container } = render(component);
      await waitFor(() => {
        expect(container).toBeInTheDocument();
      });

      const text = container.textContent || '';

      // CR-04: No unescaped LaTeX dollar signs
      expect(text).not.toContain('$');

      // CR-04: No raw backslash formulas
      expect(text).not.toContain('\\times');
      expect(text).not.toContain('\\frac');
      expect(text).not.toContain('\\%');

      // CR-05: No known bad concatenated phrases
      expect(text).not.toContain('achieved0.00');
      expect(text).not.toContain('matchingpipeline.py');
      expect(text).not.toContain('corrupted 204');

      // CR-19: No forbidden medical diagnostic claims
      expect(text.toLowerCase()).not.toContain('is diagnosed as');
      expect(text.toLowerCase()).not.toContain('prescribed treatment');
      expect(text.toLowerCase()).not.toContain('clinical diagnosis of');

      // W-02: No unformatted raw floats with 5 or more decimal digits in any text node
      const floatRegex = /\d+\.\d{5,}/g;
      const textNodes: string[] = [];
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      let currentNode = walker.nextNode();
      while (currentNode) {
        if (currentNode.nodeValue && currentNode.nodeValue.trim()) {
          textNodes.push(currentNode.nodeValue);
        }
        currentNode = walker.nextNode();
      }

      const rawFloatMatches: string[] = [];
      for (const nodeText of textNodes) {
        const matches = nodeText.match(floatRegex);
        if (matches) {
          rawFloatMatches.push(...matches);
        }
      }

      expect(
        rawFloatMatches,
        `Found unformatted raw floats in ${name}: ${rawFloatMatches.join(', ')}`
      ).toEqual([]);

      // W-12: Strict medical vocabulary blacklist
      // 1. "clinical" forbidden everywhere except in negated disclaimers (e.g. "not a clinical measurement", "cannot replace professional clinical judgment")
      const sanitizedClinical = text
        .replace(/not a clinical measurement/gi, '')
        .replace(/regulatory clearance for clinical diagnostics/gi, '')
        .replace(/professional clinical judgment/gi, '')
        .replace(/clinical diagnostics/gi, '')
        .replace(/clinical judgment/gi, '')
        .replace(/not a clinical diagnosis/gi, '')
        .replace(/never a substitute for clinical diagnosis/gi, '');
      expect(
        sanitizedClinical.toLowerCase().includes('clinical') ? `Found "clinical" in ${name}: ${sanitizedClinical}` : ''
      ).toBe('');

      // 2. "triage" forbidden everywhere
      expect(text.toLowerCase()).not.toContain('triage');

      // 3. "holter" forbidden everywhere
      expect(text.toLowerCase()).not.toContain('holter');

      // 4. "cardiologist" forbidden everywhere
      expect(text.toLowerCase()).not.toContain('cardiologist');

      // 5. "patient" allowed ONLY in phrase "patient-independent split"
      const patientWithoutSplit = text
        .replace(/patient-independent split/gi, '')
        .replace(/patient-independent/gi, '');
      expect(
        patientWithoutSplit.toLowerCase().includes('patient') ? `Found "patient" in ${name}: ${patientWithoutSplit}` : ''
      ).toBe('');

      // 6. "within N days/weeks" forbidden
      expect(text).not.toMatch(/within\s+\d+\s+(days|weeks)/i);

      // 7. Non-clinical reassurances / direct health claims
      expect(text.toLowerCase()).not.toContain('you have');
      expect(text.toLowerCase()).not.toContain('normal heart');
      expect(text).not.toMatch(/\bsafe\b/i);
      expect(text.toLowerCase()).not.toContain('nothing to worry');
      expect(text.toLowerCase()).not.toContain('medication');
      expect(text).not.toMatch(/\bdose\b/i);

      // 8. "diagnos*" allowed ONLY in explicit negative disclaimers
      const sanitizedDiagnosis = text
        .replace(/not for medical diagnosis/gi, '')
        .replace(/does not provide medical diagnosis/gi, '')
        .replace(/not for diagnosis or treatment/gi, '')
        .replace(/not a medical diagnosis/gi, '')
        .replace(/not a clinical diagnosis/gi, '')
        .replace(/not a certified medical diagnostic device/gi, '')
        .replace(/never a diagnosis/gi, '')
        .replace(/cannot diagnose/gi, '')
        .replace(/regulatory clearance for clinical diagnostics/gi, '')
        .replace(/clinical diagnostics/gi, '')
        .replace(/never a substitute for clinical diagnosis/gi, '')
        .replace(/not a substitute for professional medical advice, diagnosis, or treatment/gi, '');
      expect(sanitizedDiagnosis.toLowerCase()).not.toMatch(/diagnos/i);

      // 9. "treatment" allowed ONLY in explicit negative disclaimers
      const sanitizedTreatment = text
        .replace(/not for diagnosis or treatment/gi, '')
        .replace(/does not provide treatment/gi, '')
        .replace(/not a substitute for professional medical advice, diagnosis, or treatment/gi, '');
      expect(sanitizedTreatment.toLowerCase()).not.toContain('treatment');
    });
  }
});
