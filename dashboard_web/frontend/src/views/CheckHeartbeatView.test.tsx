import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CheckHeartbeatView } from './CheckHeartbeatView';
import { AnalyzeResponse, SamplesResponse } from '../types';

const mockSamplesData: SamplesResponse = {
  samples: [
    {
      id: 'random-forest-true-N-correct-100-0',
      label: 'true N - record 100 - beat 0 - model predicted N',
      record: '100',
      beat_number: 0,
      true_class: 'N',
      predicted_class: 'N',
      rr_prev: 288.0,
      rr_next: 290.0,
      rr_local: 289.0,
      waveform: Array(200).fill(0.12),
    },
    {
      id: 'random-forest-true-V-correct-100-1905',
      label: 'true V - record 100 - beat 1905 - model predicted V',
      record: '100',
      beat_number: 1905,
      true_class: 'V',
      predicted_class: 'V',
      rr_prev: 210.0,
      rr_next: 360.0,
      rr_local: 280.0,
      waveform: Array(200).fill(-0.25),
    },
    {
      id: 'random-forest-true-F-mispredicted-200-879',
      label: 'true F - record 200 - beat 879 - model predicted N',
      record: '200',
      beat_number: 879,
      true_class: 'F',
      predicted_class: 'N',
      rr_prev: 260.0,
      rr_next: 285.0,
      rr_local: 280.0,
      waveform: Array(200).fill(0.4),
    },
  ],
};

const mockNormalAnalyzeResponse: AnalyzeResponse = {
  model_name: 'Random Forest',
  experiment: 'phase2_offline',
  predicted_class: 'N',
  probabilities: { N: 0.962, S: 0.015, V: 0.018, F: 0.003, Q: 0.002 },
  normalized_entropy: 0.115,
  normalized_waveform: Array(200).fill(0.12),
  waveform_analysis: {
    r_amplitude: 1.84,
    polarity: 1,
    baseline: 0.02,
    qrs_width_ms: 78.5,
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
      f_noise: 0.03,
    },
  },
  risk: {
    risk_score: 12.3,
    risk_level: 'LOW',
    level_text: 'LOW RISK',
    level_icon: 'CheckCircle',
    threshold_label: 'Composite score < 30',
    confidence_score: 0.814,
    confidence_level: 'High Confidence',
    interpretation_note: 'Normal sinus rhythm waveform characteristics within expected baseline tolerances.',
    components: {
      model_severity_A: 0.032,
      rhythm_irregularity_I: 0.05,
      morphology_deviation_M: 0.105,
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

const mockHighRiskPVCAnalyzeResponse: AnalyzeResponse = {
  model_name: 'Random Forest',
  experiment: 'phase2_offline',
  predicted_class: 'V',
  probabilities: { N: 0.05, S: 0.03, V: 0.88, F: 0.03, Q: 0.01 },
  normalized_entropy: 0.32,
  normalized_waveform: Array(200).fill(-0.25),
  waveform_analysis: {
    r_amplitude: 2.45,
    polarity: -1,
    baseline: -0.05,
    qrs_width_ms: 142.0,
    qrs_method: 'half_amplitude_width',
    area_asymmetry: 0.88,
    hr_prev_bpm: 102.8,
    hr_next_bpm: 60.0,
    prematurity_index: 0.75,
    compensatory_pause_ratio: 1.28,
    cpr_note: 'Compensatory pause observed',
    quality: {
      quality_score: 0.88,
      is_inconclusive: false,
      inconclusive_reason: '',
      f_flat: 0.0,
      f_clip: 0.0,
      f_noise: 0.05,
    },
  },
  risk: {
    risk_score: 82.5,
    risk_level: 'HIGH',
    level_text: 'HIGH RISK',
    level_icon: 'AlertOctagon',
    threshold_label: 'Composite score > 70',
    confidence_score: 0.598,
    confidence_level: 'Moderate Confidence',
    interpretation_note: 'Elevated ventricular ectopy burden with marked QRS widening and compensatory pause.',
    components: {
      model_severity_A: 0.88,
      rhythm_irregularity_I: 0.72,
      morphology_deviation_M: 0.91,
      weights: { severity: 0.60, irregularity: 0.25, morphology: 0.15 },
      robust_z_scores: { z_amp: 2.1, z_width: 3.4, z_asym: 2.8 },
    },
  },
  model_reliability: {
    predicted_class: 'V',
    ds2_precision: 0.799,
    ds2_recall: 0.903,
    ds2_f_recall: 0.0,
    ds2_q_recall: 0.0,
    low_recall_warning: null,
  },
};

const mockLowQualityInconclusiveResponse: AnalyzeResponse = {
  ...mockNormalAnalyzeResponse,
  waveform_analysis: {
    ...mockNormalAnalyzeResponse.waveform_analysis,
    quality: {
      quality_score: 0.38,
      is_inconclusive: true,
      inconclusive_reason: 'Severe baseline flatline or high-frequency noise detected.',
      f_flat: 0.45,
      f_clip: 0.0,
      f_noise: 0.25,
    },
  },
  risk: {
    ...mockNormalAnalyzeResponse.risk,
    risk_level: 'INCONCLUSIVE',
    level_text: 'INCONCLUSIVE',
    level_icon: 'AlertTriangle',
    interpretation_note: 'Signal quality insufficient for automated diagnostic interpretation.',
  },
};

const mockLowRecallFResponse: AnalyzeResponse = {
  ...mockNormalAnalyzeResponse,
  predicted_class: 'F',
  model_reliability: {
    predicted_class: 'F',
    ds2_precision: 0.0,
    ds2_recall: 0.0,
    ds2_f_recall: 0.0,
    ds2_q_recall: 0.0,
    low_recall_warning: "Class 'F' has low recall (0.0%) on DS2 test set. Model may under-detect or miss beats of this class.",
  },
};

describe('CheckHeartbeatView Component Tests', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, opts?: RequestInit) => {
        if (url.includes('/api/samples')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockSamplesData,
          });
        }
        if (url.includes('/api/analyze')) {
          const body = opts?.body ? JSON.parse(opts.body as string) : {};
          if (body.waveform && body.waveform[0] === -0.25) {
            return Promise.resolve({
              ok: true,
              json: async () => mockHighRiskPVCAnalyzeResponse,
            });
          }
          if (body.waveform && body.waveform[0] === 0.4) {
            return Promise.resolve({
              ok: true,
              json: async () => mockLowRecallFResponse,
            });
          }
          return Promise.resolve({
            ok: true,
            json: async () => mockNormalAnalyzeResponse,
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'healthy' }),
        });
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders title, controls, sample beat preset chips, and input fields', async () => {
    render(<CheckHeartbeatView />);

    expect(screen.getByRole('heading', { level: 2, name: 'Check a Heartbeat' })).toBeInTheDocument();
    expect(screen.getByLabelText(/inference model/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/timeline mode/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/rr prev/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/rr next/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/rr local/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/waveform samples/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /analyze heartbeat/i })).toBeInTheDocument();

    await waitFor(() => {
      // Check preset chips for N, V, F (CR-02)
      expect(screen.getByRole('button', { name: /true N - record 100/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /true V - record 100/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /true F - record 200/i })).toBeInTheDocument();
    });
  });

  it('analyzes normal beat and renders LOW RISK badge, entropy, and probabilities', async () => {
    render(<CheckHeartbeatView />);

    await waitFor(() => {
      expect(screen.getByRole('region', { name: /risk level: low/i })).toBeInTheDocument();
    });

    expect(screen.getByText('LOW RISK')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument(); // risk score
    expect(screen.getByText('/ 100')).toBeInTheDocument();
    expect(screen.getByText(/Normal and related \(N\)/i)).toBeInTheDocument();
    expect(screen.getByText('0.115')).toBeInTheDocument(); // entropy

    // Probability bars
    expect(screen.getByText('96.2%')).toBeInTheDocument();
  });

  it('switches to VEB sample beat and renders HIGH RISK badge with score > 70', async () => {
    render(<CheckHeartbeatView />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /true V - record 100/i })).toBeInTheDocument();
    });

    // Click V sample chip
    fireEvent.click(screen.getByRole('button', { name: /true V - record 100/i }));

    // Click Analyze button
    const analyzeBtn = screen.getByRole('button', { name: /analyze heartbeat/i });
    fireEvent.click(analyzeBtn);

    await waitFor(() => {
      expect(screen.getByRole('region', { name: /risk level: high/i })).toBeInTheDocument();
    });

    expect(screen.getByText('HIGH RISK')).toBeInTheDocument();
    expect(screen.getByText('83')).toBeInTheDocument(); // rounded risk score 82.5 -> 83
    expect(screen.getByText(/Ventricular Ectopic/i)).toBeInTheDocument();
    expect(screen.getByText('88.0%')).toBeInTheDocument(); // V probability
  });

  it('renders "Why" decomposition formula and component breakdown', async () => {
    render(<CheckHeartbeatView />);

    await waitFor(() => {
      expect(screen.getByText(/Model Severity \(A\)/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Rhythm Irregularity \(I\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Morphology \(M\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Weight 60%/i)).toBeInTheDocument();
    expect(screen.getByText(/Weight 25%/i)).toBeInTheDocument();
    expect(screen.getByText(/Weight 15%/i)).toBeInTheDocument();
  });

  it('renders low-recall warning banner when predicted class has low DS2 recall', async () => {
    render(<CheckHeartbeatView />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /true F - record 200/i })).toBeInTheDocument();
    });

    // Click F sample chip
    fireEvent.click(screen.getByRole('button', { name: /true F - record 200/i }));

    // Click Analyze button
    const analyzeBtn = screen.getByRole('button', { name: /analyze heartbeat/i });
    fireEvent.click(analyzeBtn);

    await waitFor(() => {
      expect(screen.getByText('Low Minority-Class Sensitivity')).toBeInTheDocument();
    });

    expect(
      screen.getByText(/Class 'F' has low recall \(0\.0%\) on DS2 test set/i)
    ).toBeInTheDocument();
  });

  it('handles flexible waveform delimiters and clear button (CR-21)', async () => {
    render(<CheckHeartbeatView />);

    const textarea = screen.getByPlaceholderText(/paste 200 numerical values/i);
    // Paste mixed delimiter string (spaces, commas, tabs, newlines) with 10 values
    fireEvent.change(textarea, { target: { value: '0.1, 0.2\t0.3\n0.4  0.5,0.6 0.7\t0.8\n0.9, 1.0' } });

    expect(screen.getByText('10 / 200 samples')).toBeInTheDocument();

    // Click Clear button
    const clearBtn = screen.getByRole('button', { name: /clear/i });
    fireEvent.click(clearBtn);

    expect(screen.getByText('0 / 200 samples')).toBeInTheDocument();
    expect((textarea as HTMLTextAreaElement).value).toBe('');
  });

  it('disables rr_next input when switching to Phase 4 Causal timeline', async () => {
    render(<CheckHeartbeatView />);

    const expSelect = screen.getByLabelText(/timeline mode/i);
    fireEvent.change(expSelect, { target: { value: 'phase4_causal' } });

    const rrNextInput = screen.getByLabelText(/rr next/i);
    expect(rrNextInput).toBeDisabled();
    expect(screen.getByText(/\* Future RR interval disabled in Causal mode/i)).toBeInTheDocument();
  });

  it('renders INCONCLUSIVE risk level when signal quality guardrail triggers (Q < 0.50)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.includes('/api/samples')) {
          return Promise.resolve({ ok: true, json: async () => mockSamplesData });
        }
        if (url.includes('/api/analyze')) {
          return Promise.resolve({ ok: true, json: async () => mockLowQualityInconclusiveResponse });
        }
        return Promise.resolve({ ok: true, json: async () => ({ status: 'healthy' }) });
      })
    );

    render(<CheckHeartbeatView />);

    await waitFor(() => {
      expect(screen.getByRole('region', { name: /risk level: inconclusive/i })).toBeInTheDocument();
    });

    expect(screen.getByText('INCONCLUSIVE')).toBeInTheDocument();
    expect(screen.getByText('Signal Quality Guardrail Triggered')).toBeInTheDocument();
    expect(screen.getByText(/Severe baseline flatline or high-frequency noise detected/i)).toBeInTheDocument();
  });
});
