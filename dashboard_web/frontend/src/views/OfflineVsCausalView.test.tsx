import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { OfflineVsCausalView } from './OfflineVsCausalView';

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
        S: {
          phase2_f1: 0.1047,
          phase4_f1: 0.0903,
          f1_difference: -0.0144,
          phase2_recall: 0.0579,
          phase4_recall: 0.0511,
          recall_difference: -0.0068,
          support_phase2: 1780,
          support_phase4: 1781,
        },
        V: {
          phase2_f1: 0.848,
          phase4_f1: 0.8375,
          f1_difference: -0.0105,
          phase2_recall: 0.9028,
          phase4_recall: 0.7827,
          recall_difference: -0.1201,
          support_phase2: 3199,
          support_phase4: 3199,
        },
        F: {
          phase2_f1: 0.0,
          phase4_f1: 0.0,
          f1_difference: 0.0,
          phase2_recall: 0.0,
          phase4_recall: 0.0,
          recall_difference: 0.0,
          support_phase2: 387,
          support_phase4: 387,
        },
        Q: {
          phase2_f1: 0.0,
          phase4_f1: 0.0,
          f1_difference: 0.0,
          phase2_recall: 0.0,
          phase4_recall: 0.0,
          recall_difference: 0.0,
          support_phase2: 7,
          support_phase4: 7,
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
      per_class: {
        N: {
          phase2_f1: 0.8463,
          phase4_f1: 0.8945,
          f1_difference: 0.0482,
          phase2_recall: 0.7626,
          phase4_recall: 0.8282,
          recall_difference: 0.0656,
          support_phase2: 40300,
          support_phase4: 40319,
        },
        S: {
          phase2_f1: 0.0458,
          phase4_f1: 0.3064,
          f1_difference: 0.2606,
          phase2_recall: 0.0539,
          phase4_recall: 0.4222,
          recall_difference: 0.3683,
          support_phase2: 1780,
          support_phase4: 1781,
        },
        V: {
          phase2_f1: 0.5244,
          phase4_f1: 0.5252,
          f1_difference: 0.0008,
          phase2_recall: 0.8274,
          phase4_recall: 0.8784,
          recall_difference: 0.051,
          support_phase2: 3199,
          support_phase4: 3199,
        },
        F: {
          phase2_f1: 0.011,
          phase4_f1: 0.0037,
          f1_difference: -0.0073,
          phase2_recall: 0.062,
          phase4_recall: 0.0052,
          recall_difference: -0.0568,
          support_phase2: 387,
          support_phase4: 387,
        },
        Q: {
          phase2_f1: 0.0,
          phase4_f1: 0.0,
          f1_difference: 0.0,
          phase2_recall: 0.0,
          phase4_recall: 0.0,
          recall_difference: 0.0,
          support_phase2: 7,
          support_phase4: 7,
        },
      },
    },
  },
};

describe('OfflineVsCausalView Component Tests', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.includes('/api/phase4/comparison')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockPhase4ComparisonData,
          });
        }
        return Promise.resolve({ ok: true, json: async () => ({}) });
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders heading, timeline specs, and latency difference', async () => {
    render(<OfflineVsCausalView />);
    expect(screen.getByRole('heading', { level: 2, name: 'Offline vs Causal' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Window Alignment & Feature Timing')).toBeInTheDocument();
    });

    // Check Phase 2 and Phase 4 specs
    expect(screen.getByText('302.8 ms delay after R-peak')).toBeInTheDocument();
    expect(screen.getByText('0.0 ms delay (Immediate at R)')).toBeInTheDocument();
    expect(screen.getByText('R - 90 .. R + 109 samples')).toBeInTheDocument();
    expect(screen.getByText('R - 199 .. R samples')).toBeInTheDocument();
  });

  it('renders the distinct sample population warning banner (+20 beats)', async () => {
    render(<OfflineVsCausalView />);

    await waitFor(() => {
      expect(screen.getByText(/Distinct Sample Populations/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/45,673 test beats/i)).toBeInTheDocument();
    expect(screen.getByText(/45,693 test beats/i)).toBeInTheDocument();
    expect(screen.getAllByText(/\+20 beats/i).length).toBeGreaterThanOrEqual(1);

  });

  it('renders delta summary cards for Random Forest and 1D-CNN', async () => {
    render(<OfflineVsCausalView />);

    await waitFor(() => {
      // Phase 4 RF macro-F1
      expect(screen.getByText('0.3784')).toBeInTheDocument();
      // Phase 4 CNN macro-F1
      expect(screen.getByText('0.3460')).toBeInTheDocument();
    });

    // Verify deltas in signed metric units without arrows
    expect(screen.getByText('Delta macro-F1 -0.0076')).toBeInTheDocument(); // RF F1 delta
    expect(screen.getByText('Delta macro-F1 +0.0605')).toBeInTheDocument(); // CNN F1 delta
  });

  it('renders per-class comparative table with support and delta columns', async () => {
    render(<OfflineVsCausalView />);

    await waitFor(() => {
      expect(screen.getByText('Per-Class Detailed Comparison')).toBeInTheDocument();
    });

    // Canonical classes in table
    expect(screen.getByText('Normal and related (N)')).toBeInTheDocument();
    expect(screen.getByText('Supraventricular ectopic (S)')).toBeInTheDocument();
    expect(screen.getByText('Ventricular ectopic (V)')).toBeInTheDocument();
    expect(screen.getByText('Fusion of ventricular and normal (F)')).toBeInTheDocument();
    expect(screen.getByText('Unknown or unclassifiable (Q)')).toBeInTheDocument();

    // Verify supports
    expect(screen.getByText('40,300')).toBeInTheDocument();
    expect(screen.getByText('40,319')).toBeInTheDocument();
    expect(screen.getByText('1,780')).toBeInTheDocument();
    expect(screen.getByText('1,781')).toBeInTheDocument();
  });

  it('switches model tab to 1D-CNN in the per-class table', async () => {
    render(<OfflineVsCausalView />);

    await waitFor(() => {
      expect(screen.getByText('Per-Class Detailed Comparison')).toBeInTheDocument();
    });

    const cnnTab = screen.getByRole('tab', { name: '1D-CNN' });
    fireEvent.click(cnnTab);

    // Verify S class delta for CNN (+0.2606 F1 delta)
    expect(screen.getByText('+0.2606')).toBeInTheDocument();
    expect(screen.getByText('+0.3683')).toBeInTheDocument(); // S class recall delta
  });

  it('displays isolated error message when Phase 4 artifacts are missing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('comparison.json not found'))
    );

    render(<OfflineVsCausalView />);

    await waitFor(() => {
      expect(screen.getByText('Phase 4 Artifact Unavailable')).toBeInTheDocument();
      expect(screen.getByText(/comparison\.json not found/i)).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });
});
