import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { UploadEcgView } from './UploadEcgView';

const mockDemoList = [
  {
    id: 'normal_100',
    record: '100',
    label: 'Demo: Record 100 - Normal Sinus Rhythm (10s)',
    description: 'Clean normal sinus rhythm from Record 100',
  },
  {
    id: 'arrhythmia_200',
    record: '200',
    label: 'Demo: Record 200 - Ventricular Ectopy (10s)',
    description: 'Ventricular arrhythmia from Record 200',
  },
];

const mockDecodeResponse = {
  valid: true,
  filename: 'normal_100.wav',
  original_sample_rate: 360,
  target_sample_rate: 360,
  original_duration_seconds: 10.0,
  channels: 1,
  selected_channel: 0,
  num_samples_original: 3600,
  num_samples_resampled: 3600,
  ecg_likeness: {
    passed: true,
    failed_checks: [],
    band_energy_ratio: 0.914,
    zero_crossing_rate: 0.064,
    detected_peak_count: 12,
    median_peak_interval_samples: 295.0,
    details: 'All ECG likeness criteria passed',
  },
  resampled_signal: new Array(100).fill(0.1),
};

const mockAnalyzeResponse = {
  filename: 'normal_100.wav',
  duration_seconds: 10.0,
  sample_rate: 360,
  total_samples: 3600,
  model_name: 'Random Forest',
  timeline_mode: 'phase2_offline',
  rhythm_summary: {
    total_beats: 12,
    mean_hr_bpm: 73.2,
    min_hr_bpm: 70.0,
    max_hr_bpm: 77.0,
    class_counts: { N: 12, S: 0, V: 0, F: 0, Q: 0 },
    burden_percentages: { N: 100.0, S: 0.0, V: 0.0, F: 0.0, Q: 0.0 },
    max_risk_level: 'LOW',
    max_risk_score: 14.2,
    pause_count: 0,
    duration_seconds: 10.0,
  },
  beats: [
    {
      beat_index: 0,
      r_peak_sample: 295,
      time_seconds: 0.819,
      rr_prev: 295.0,
      rr_next: 295.0,
      rr_local: 295.0,
      predicted_class: 'N',
      probabilities: { N: 0.98, S: 0.01, V: 0.01, F: 0.0, Q: 0.0 },
      confidence: 0.98,
      risk_score: 14.2,
      risk_level: 'LOW',
      qrs_duration_ms: 61.1,
      morphology_score: 0.22,
      fwhm_ms: 22.4,
    },
    {
      beat_index: 1,
      r_peak_sample: 590,
      time_seconds: 1.639,
      rr_prev: 295.0,
      rr_next: 295.0,
      rr_local: 295.0,
      predicted_class: 'N',
      probabilities: { N: 0.97, S: 0.01, V: 0.02, F: 0.0, Q: 0.0 },
      confidence: 0.97,
      risk_score: 13.8,
      risk_level: 'LOW',
      qrs_duration_ms: 60.5,
      morphology_score: 0.21,
      fwhm_ms: 22.4,
    },
  ],
  signal_samples: new Array(100).fill(0.1),
  recommendation: {
    triage_tier: 'ROUTINE',
    title: 'Routine Monitoring / Normal Screening',
    urgency_level: 'low',
    primary_action: 'No immediate clinical escalation indicated based on recorded single-lead rhythm strip.',
    recommended_timeframe: 'Routine follow-up during next scheduled physical exam',
    clinical_rationale: ['Underlying rhythm demonstrates predominantly low-risk morphology.'],
    technical_notes: [],
    symptom_escalation_applied: false,
    symptoms_reported: [],
    disclaimer: 'Academic research prototype only. This software is NOT a certified medical diagnostic device.',
  },
};

const mockEscalatedRecommendation = {
  triage_tier: 'EMERGENCY',
  title: 'Emergency Medical Evaluation (Immediate)',
  urgency_level: 'critical',
  primary_action: 'Seek immediate emergency medical attention (Call 911 / Local Emergency Services).',
  recommended_timeframe: 'Immediate / Emergency services',
  clinical_rationale: [
    'RED-FLAG SYMPTOM: Chest pain, pressure, tightness, or discomfort.',
    'Underlying rhythm demonstrates predominantly low-risk morphology.',
  ],
  technical_notes: [],
  symptom_escalation_applied: true,
  symptoms_reported: ['Chest pain, pressure, tightness, or discomfort'],
  disclaimer: 'Academic research prototype only. This software is NOT a certified medical diagnostic device.',
};

describe('UploadEcgView Component Tests', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/api/wav/demo/list')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockDemoList,
          });
        }
        if (url.includes('/api/wav/demo/')) {
          const fakeBlob = new Blob(['RIFF....WAVEfmt '], { type: 'audio/wav' });
          return Promise.resolve({
            ok: true,
            blob: async () => fakeBlob,
          });
        }
        if (url.includes('/api/wav/decode')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockDecodeResponse,
          });
        }
        if (url.includes('/api/ecg/analyze')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockAnalyzeResponse,
          });
        }
        if (url.includes('/api/ecg/recommendations')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockEscalatedRecommendation,
          });
        }
        return Promise.reject(new Error(`Unhandled URL: ${url}`));
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Step 1 with heading, dropzone, demo chips, and controls', async () => {
    render(<UploadEcgView />);

    expect(screen.getByRole('heading', { level: 2, name: /upload ecg \(wav\) pipeline/i })).toBeInTheDocument();
    expect(screen.getByText(/Step 1: Select or Upload ECG Audio Recording/i)).toBeInTheDocument();
    expect(screen.getByText(/Click to select or drag and drop a WAV file/i)).toBeInTheDocument();

    // Check demo chips loaded
    await waitFor(() => {
      expect(screen.getByText(/▶ Demo: Record 100 - Normal Sinus Rhythm/i)).toBeInTheDocument();
    });

    expect(screen.getByLabelText(/Inference Model/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Timeline Mode/i)).toBeInTheDocument();
  });

  it('allows selecting a demo recording and running full 5-step analysis', async () => {
    render(<UploadEcgView />);

    // 1. Click demo chip
    const demoBtn = await screen.findByText(/▶ Demo: Record 100 - Normal Sinus Rhythm/i);
    fireEvent.click(demoBtn);

    // Wait for demo file to be selected
    await waitFor(() => {
      expect(screen.getByText(/normal_100\.wav/i)).toBeInTheDocument();
    });

    // 2. Click Decode & Analyze ECG
    const analyzeBtn = screen.getByRole('button', { name: /Decode & Analyze ECG/i });
    fireEvent.click(analyzeBtn);

    // 3. Advances to Step 2: Signal Quality
    await waitFor(() => {
      expect(screen.getByText(/Step 2: Signal Quality & Heuristic ECG-Likeness Verification/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/91\.4%/i)).toBeInTheDocument(); // Band energy ratio
    expect(screen.getByText(/0\.064/i)).toBeInTheDocument(); // ZCR

    // 4. Click Next: Review R-Peaks -> Step 3
    const nextRPeakBtn = screen.getByRole('button', { name: /Next: Review R-Peaks/i });
    fireEvent.click(nextRPeakBtn);
    expect(screen.getByText(/Step 3: Pan-Tompkins R-Peak Review & Manual Editor/i)).toBeInTheDocument();
    expect(screen.getByText(/Reset to Auto-Detected/i)).toBeInTheDocument();

    // 5. Click Next: Beat Tape & Rhythm -> Step 4
    const nextBeatTapeBtn = screen.getByRole('button', { name: /Next: Beat Tape & Rhythm/i });
    fireEvent.click(nextBeatTapeBtn);
    expect(screen.getByText(/Step 4: Rhythm Summary & Beat Classification Tape/i)).toBeInTheDocument();
    expect(screen.getByText(/73\.2 BPM/i)).toBeInTheDocument();

    // 6. Click Next: Clinical Guidance -> Step 5
    const nextGuidanceBtn = screen.getByRole('button', { name: /Next: Clinical Guidance/i });
    fireEvent.click(nextGuidanceBtn);
    expect(screen.getByText(/Step 5: Clinical Guidance, Symptom Escalation & Report Export/i)).toBeInTheDocument();
    expect(screen.getByText(/Routine Monitoring \/ Normal Screening/i)).toBeInTheDocument();
  });

  it('dynamically escalates to EMERGENCY when Chest Pain symptom is checked in Step 5', async () => {
    render(<UploadEcgView />);

    // Fast-forward to step 5 by analyzing demo
    const demoBtn = await screen.findByText(/▶ Demo: Record 100 - Normal Sinus Rhythm/i);
    fireEvent.click(demoBtn);
    await waitFor(() => expect(screen.getByText(/normal_100\.wav/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Decode & Analyze ECG/i }));
    await waitFor(() => expect(screen.getByText(/Step 2:/i)).toBeInTheDocument());

    // Jump to step 5 directly using stepper nav
    const step5NavBtn = screen.getByRole('button', { name: /5\. Guidance/i });
    fireEvent.click(step5NavBtn);
    expect(screen.getByText(/Step 5: Clinical Guidance/i)).toBeInTheDocument();

    // Currently ROUTINE
    expect(screen.getByText(/Routine Monitoring \/ Normal Screening/i)).toBeInTheDocument();

    // Toggle Chest Pain symptom checkbox
    const chestPainCheckbox = screen.getByRole('checkbox', {
      name: /Chest pain, tightness, or pressure/i,
    });
    fireEvent.click(chestPainCheckbox);

    // Verify escalated to EMERGENCY
    await waitFor(() => {
      expect(screen.getByText(/Emergency Medical Evaluation \(Immediate\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Seek immediate emergency medical attention/i)).toBeInTheDocument();
  });

  it('triggers window.print when Print / Save PDF button is clicked', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    render(<UploadEcgView />);
    const demoBtn = await screen.findByText(/▶ Demo: Record 100 - Normal Sinus Rhythm/i);
    fireEvent.click(demoBtn);
    await waitFor(() => expect(screen.getByText(/normal_100\.wav/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Decode & Analyze ECG/i }));
    await waitFor(() => expect(screen.getByText(/Step 2:/i)).toBeInTheDocument());

    const step5NavBtn = screen.getByRole('button', { name: /5\. Guidance/i });
    fireEvent.click(step5NavBtn);

    const printBtn = screen.getByRole('button', { name: /Print \/ Save PDF/i });
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalled();
  });

  it('rejects files larger than 10 MB client-side', () => {
    render(<UploadEcgView />);
    const fileInput = screen.getByLabelText(/Upload WAV File/i);

    // Create 11 MB dummy file
    const largeFile = new File(['x'.repeat(11 * 1024 * 1024)], 'large_recording.wav', {
      type: 'audio/wav',
    });

    fireEvent.change(fileInput, { target: { files: [largeFile] } });
    expect(screen.getByText(/Selected file exceeds maximum allowed size of 10 MB/i)).toBeInTheDocument();
  });
});
