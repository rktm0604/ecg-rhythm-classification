import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { OverviewView } from './OverviewView';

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

describe('OverviewView Component Tests', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockSummary,
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders loading state initially and then displays summary data', async () => {
    render(<OverviewView />);
    expect(screen.getByRole('heading', { level: 2, name: 'Overview' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('45,673')).toBeInTheDocument();
    });

    // Check subtitle
    expect(screen.getByText(/held-out test beats \(DS2\)/i)).toBeInTheDocument();
  });

  it('renders model cards with Macro-F1 and Accuracy, plus minority warnings', async () => {
    render(<OverviewView />);

    await waitFor(() => {
      // Random forest metrics
      expect(screen.getByText('0.3860')).toBeInTheDocument();
      expect(screen.getByText('94.44%')).toBeInTheDocument();

      // 1D-CNN metrics
      expect(screen.getByText('0.2855')).toBeInTheDocument();
      expect(screen.getByText('73.35%')).toBeInTheDocument();
    });

    // Mandatory minority warning adjacent to RF accuracy
    expect(screen.getByText(/Missed all 387 F \(0.00 recall\) & all 7 Q \(0.00 recall\)/i)).toBeInTheDocument();
  });

  it('renders the prominent minority class warning banner', async () => {
    render(<OverviewView />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 4,
          name: /Critical Observation: Severe Class Imbalance in DS2/i,
        })
      ).toBeInTheDocument();
    });

    expect(screen.getByText(/40,300 beats \(88.24%\)/i)).toBeInTheDocument();
    expect(screen.getByText(/387 beats, 0.85%/i)).toBeInTheDocument();
    expect(screen.getByText(/7 beats, 0.015%/i)).toBeInTheDocument();
  });

  it('renders all 5 AAMI classes in the table with test numbers', async () => {
    render(<OverviewView />);

    await waitFor(() => {
      expect(screen.getByText('Normal & Bundle Branch Blocks')).toBeInTheDocument();
      expect(screen.getByText('Supraventricular Ectopic (APC, Nodal)')).toBeInTheDocument();
      expect(screen.getByText('Ventricular Ectopic (PVC)')).toBeInTheDocument();
      expect(screen.getByText('Fusion of Ventricular & Normal')).toBeInTheDocument();
      expect(screen.getByText('Paced or Unclassifiable')).toBeInTheDocument();
    });

    // Verify test counts
    expect(screen.getByText('40,300')).toBeInTheDocument();
    expect(screen.getByText('1,780')).toBeInTheDocument();
    expect(screen.getByText('3,199')).toBeInTheDocument();
    expect(screen.getByText('387')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
  });

  it('renders partition record chips (18 fit, 5 val, 20 test)', async () => {
    render(<OverviewView />);

    await waitFor(() => {
      expect(screen.getByText('DS1 Fit Records')).toBeInTheDocument();
      expect(screen.getByText('DS1 Validation Records')).toBeInTheDocument();
      expect(screen.getByText('DS2 Held-Out Test Records')).toBeInTheDocument();
    });

    // Check specific records are visible as chips
    expect(screen.getByText('106')).toBeInTheDocument();
    expect(screen.getByText('101')).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
  });

  it('toggles scale between Log10 and Linear', async () => {
    render(<OverviewView />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /linear scale/i })).toBeInTheDocument();
    });

    const linearBtn = screen.getByRole('button', { name: /linear scale/i });
    const logBtn = screen.getByRole('button', { name: /log10 scale/i });

    expect(logBtn).toHaveClass('active');
    expect(linearBtn).not.toHaveClass('active');

    fireEvent.click(linearBtn);
    expect(linearBtn).toHaveClass('active');
    expect(logBtn).not.toHaveClass('active');
  });

  it('handles fetch error and displays retry button', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network error loading summary'))
    );

    render(<OverviewView />);

    await waitFor(() => {
      expect(screen.getByText('Error Loading Phase 2 Artifacts')).toBeInTheDocument();
      expect(screen.getByText(/Network error loading summary/i)).toBeInTheDocument();
    });

    const retryBtn = screen.getByRole('button', { name: /retry/i });
    expect(retryBtn).toBeInTheDocument();
  });
});
