import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { UploadEcgView } from './UploadEcgView';

const mockDemoList = [
  {
    id: 'normal_100',
    record: '100',
    label: 'Demo: MIT-BIH Record 100 (10s excerpt)',
    description: '10-second single-lead excerpt from MIT-BIH Record 100.',
  },
  {
    id: 'arrhythmia_200',
    record: '200',
    label: 'Demo: MIT-BIH Record 200 (10s excerpt)',
    description: '10-second single-lead excerpt from MIT-BIH Record 200.',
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
    version: '2.0.0',
    tier_id: 'T1',
    tier_title: 'No beats were flagged',
    next_step: {
      index: 1,
      label: 'Keep your report',
    },
    urgent: false,
    cards: [
      {
        id: 'card-tier-t1',
        kind: 'tier',
        severity: 'info',
        title: 'No beats were flagged',
        body: 'None of the 15 beats we could check was flagged by the model.',
        bullets: [
          'Keep this reading if you are tracking your heart over time.',
          'If you feel unwell, do not wait for an app: speak to a doctor.',
        ],
        rule_ids: ['RULE_TIER_T1'],
      },
    ],
    cannot_tell: [
      'It reads one lead only and cannot check for many heart conditions.',
      'A short recording can miss problems that come and go.',
    ],
    rule_trace: [
      {
        rule_id: 'RULE_TIER_T1',
        expression: 'k == 0',
        values: { k: 0 },
        passed: true,
      },
    ],
    numbers: { n: 15, k: 0, high_k: 0, pct: 0.0, lo: 0.0, hi: 20.0, quality: 0.95 },
    disclaimer: 'Academic research prototype only.',
  },
};

const mockEscalatedRecommendation = {
  version: '2.0.0',
  tier_id: 'T1',
  tier_title: 'No beats were flagged',
  next_step: {
    index: 4,
    label: 'Get urgent medical care',
  },
  urgent: true,
  cards: [
    {
      id: 'card-urgent-symptom',
      kind: 'urgent_symptom',
      severity: 'critical',
      title: 'Your symptoms come first',
      body: 'You ticked: Chest pain, pressure or tightness. These can need urgent care.',
      bullets: ['Seek urgent medical attention now.'],
      rule_ids: ['RULE_SYMPTOM_URGENT'],
    },
    {
      id: 'card-tier-t1',
      kind: 'tier',
      severity: 'info',
      title: 'No beats were flagged',
      body: 'None of the 15 beats we could check was flagged by the model.',
      bullets: ['Keep this reading if you are tracking your heart over time.'],
      rule_ids: ['RULE_TIER_T1'],
    },
  ],
  cannot_tell: ['It reads one lead only and cannot check for many heart conditions.'],
  rule_trace: [
    {
      rule_id: 'RULE_SYMPTOM_URGENT',
      expression: 'len(urgent_symptoms) > 0',
      values: { urgent_symptoms_count: 1 },
      passed: true,
    },
  ],
  numbers: { n: 15, k: 0, high_k: 0, pct: 0.0, lo: 0.0, hi: 20.0, quality: 0.95 },
  disclaimer: 'Academic research prototype only.',
};

describe('UploadEcgView Component Tests', () => {
  beforeEach(() => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      fillRect: vi.fn(),
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      strokeRect: vi.fn(),
      fillText: vi.fn(),
      scale: vi.fn(),
    })) as any;

    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/api/phase2/summary')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              comparisons: [
                { split: 'DS2 final test', model: 'Random Forest', macro_f1: 0.3860 },
                { split: 'DS2 final test', model: '1D-CNN', macro_f1: 0.2855 },
              ],
            }),
          });
        }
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
        if (url.includes('/api/recommend') || url.includes('/api/ecg/recommendations')) {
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
    expect(screen.getByText(/Step 1: Add file/i)).toBeInTheDocument();
    expect(screen.getByText(/Drag and drop a/i)).toBeInTheDocument();

    // Check demo chips loaded with non-diagnostic labels
    await waitFor(() => {
      expect(screen.getByText(/▶ Demo: MIT-BIH Record 100/i)).toBeInTheDocument();
    });

    expect(screen.getByRole('radiogroup', { name: /Inference Model/i })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: /Experiment Mode/i })).toBeInTheDocument();
  });

  it('allows selecting a demo recording and running full 5-step analysis', async () => {
    render(<UploadEcgView />);

    // 1. Click demo chip
    const demoBtn = await screen.findByText(/▶ Demo: MIT-BIH Record 100/i);
    fireEvent.click(demoBtn);

    // Wait for demo file to be selected in FileChip
    await waitFor(() => {
      expect(screen.getAllByText(/normal_100\.wav/i).length).toBeGreaterThan(0);
    });

    // 2. Click Check signal (StepFooter button, not stepper)
    const analyzeBtns = screen.getAllByRole('button', { name: /Check signal/i });
    const analyzeBtn = analyzeBtns[analyzeBtns.length - 1];
    fireEvent.click(analyzeBtn);

    // 3. Advances to Step 2: Check signal
    await waitFor(() => {
      expect(screen.getByText(/Step 2: Check signal/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/This looks like an ECG/i)).toBeInTheDocument();
    expect(screen.getByText(/91\.4%/i)).toBeInTheDocument(); // Band energy ratio
    expect(screen.getByText(/0\.064/i)).toBeInTheDocument(); // ZCR

    // 4. Click Review R-peaks -> Step 3
    const rPeakBtns = screen.getAllByRole('button', { name: /Review R-peaks/i });
    fireEvent.click(rPeakBtns[rPeakBtns.length - 1]);
    expect(screen.getByText(/Step 3: Review R-peaks/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Peak \(A\)/i })).toBeInTheDocument();

    // 5. Click Analyse beats -> Step 4
    const nextBeatTapeBtn = screen.getByRole('button', { name: /Analyse beats/i });
    fireEvent.click(nextBeatTapeBtn);
    expect(screen.getByText(/Step 4: Results/i)).toBeInTheDocument();
    expect(screen.getByText(/Based on 2 peaks \(0 edited\)/i)).toBeInTheDocument();
    expect(screen.getByText(/73\.2 BPM/i)).toBeInTheDocument();

    // Open Beat Drawer from BeatCard & toggle Table View
    const beat1Card = screen.getByRole('button', { name: /Beat 1 at 0\.82s/i });
    fireEvent.click(beat1Card);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });

    const tableToggle = screen.getByRole('button', { name: /^Table$/i });
    fireEvent.click(tableToggle);
    expect(screen.getByRole('button', { name: /Export CSV/i })).toBeInTheDocument();

    // 6. Click Next steps -> Step 5
    const nextGuidanceBtns = screen.getAllByRole('button', { name: /Next steps/i });
    fireEvent.click(nextGuidanceBtns[nextGuidanceBtns.length - 1]);
    expect(screen.getByText(/Step 5: Review.*Guidance/i)).toBeInTheDocument();
    expect(screen.getByText(/Step 1: Keep your report/i)).toBeInTheDocument();
  });

  it('dynamically escalates to Step 4: Get urgent medical care when Chest Pain is checked in Step 5', async () => {
    render(<UploadEcgView />);

    // Fast-forward to step 5 by analyzing demo
    const demoBtn = await screen.findByText(/▶ Demo: MIT-BIH Record 100/i);
    fireEvent.click(demoBtn);
    await waitFor(() => expect(screen.getAllByText(/normal_100\.wav/i).length).toBeGreaterThan(0));

    const checkBtns1 = screen.getAllByRole('button', { name: /Check signal/i });
    fireEvent.click(checkBtns1[checkBtns1.length - 1]);
    await waitFor(() => expect(screen.getByText(/Step 2: Check signal/i)).toBeInTheDocument());

    // Jump to step 5 directly using stepper nav
    const step5NavBtn = screen.getByRole('button', { name: /Next steps/i });
    fireEvent.click(step5NavBtn);
    expect(screen.getByText(/Step 5: Review Screening Guidance/i)).toBeInTheDocument();

    // Initial baseline: Step 1: Keep your report
    expect(screen.getByText(/Step 1: Keep your report/i)).toBeInTheDocument();

    // Toggle Chest Pain symptom checkbox
    const chestPainCheckbox = screen.getByRole('checkbox', {
      name: /Chest pain, pressure or tightness/i,
    });
    fireEvent.click(chestPainCheckbox);

    // Verify escalated to Step 4: Get urgent medical care
    await waitFor(() => {
      expect(screen.getByText(/Step 4: Get urgent medical care/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Your symptoms come first/i)).toBeInTheDocument();
  });

  it('triggers window.print when Print / Save PDF button is clicked', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    render(<UploadEcgView />);
    const demoBtn = await screen.findByText(/▶ Demo: MIT-BIH Record 100/i);
    fireEvent.click(demoBtn);
    await waitFor(() => expect(screen.getAllByText(/normal_100\.wav/i).length).toBeGreaterThan(0));

    const checkBtns1 = screen.getAllByRole('button', { name: /Check signal/i });
    fireEvent.click(checkBtns1[checkBtns1.length - 1]);
    await waitFor(() => expect(screen.getByText(/Step 2: Check signal/i)).toBeInTheDocument());

    const step5NavBtn = screen.getByRole('button', { name: /Next steps/i });
    fireEvent.click(step5NavBtn);

    const printBtn = screen.getByRole('button', { name: /Print \/ Save PDF/i });
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalled();
  });

  it('rejects files larger than 10 MB client-side', async () => {
    render(<UploadEcgView />);
    const fileInput = screen.getByLabelText(/Upload WAV ECG file/i);

    // Create 11 MB dummy file
    const largeFile = new File(['x'.repeat(11 * 1024 * 1024)], 'large_recording.wav', {
      type: 'audio/wav',
    });

    fireEvent.change(fileInput, { target: { files: [largeFile] } });
    await waitFor(() => {
      expect(screen.getByText(/exceeds maximum 10 MB limit/i)).toBeInTheDocument();
    });
  });
});
