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

describe('App Shell, Navigation, and Disclaimer Tests', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.includes('/api/phase2/summary')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockSummaryData,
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

  it('renders all 6 views in navigation and allows switching views', async () => {
    render(<App />);

    // Check all 6 view buttons are present
    const overviewBtn = screen.getByRole('button', { name: /overview/i });
    const modelsBtn = screen.getByRole('button', { name: /model comparison/i });
    const causalBtn = screen.getByRole('button', { name: /offline vs causal/i });
    const predictionsBtn = screen.getByRole('button', { name: /test predictions/i });
    const analyzeBtn = screen.getByRole('button', { name: /check a heartbeat/i });
    const methodBtn = screen.getByRole('button', { name: /method & limitations/i });

    expect(overviewBtn).toBeInTheDocument();
    expect(modelsBtn).toBeInTheDocument();
    expect(causalBtn).toBeInTheDocument();
    expect(predictionsBtn).toBeInTheDocument();
    expect(analyzeBtn).toBeInTheDocument();
    expect(methodBtn).toBeInTheDocument();

    // Default view is Overview
    expect(screen.getByRole('heading', { level: 2, name: 'Overview' })).toBeInTheDocument();

    // Switch to Model Comparison
    fireEvent.click(modelsBtn);
    expect(screen.getByRole('heading', { level: 2, name: 'Model Comparison' })).toBeInTheDocument();

    // Switch to Check a Heartbeat
    fireEvent.click(analyzeBtn);
    expect(screen.getByRole('heading', { level: 2, name: 'Check a Heartbeat' })).toBeInTheDocument();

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
