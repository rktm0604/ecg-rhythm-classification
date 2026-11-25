import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ModelComparisonView } from './ModelComparisonView';

const mockModelsList = {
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

const mockModelDetailRF = {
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


const mockModelDetailCNN = {
  model_name: '1D-CNN',
  labels: ['N', 'S', 'V', 'F', 'Q'],
  validation: {
    macro_f1: 0.3717,
    accuracy: 0.7516,
    report: {
      N: { precision: 0.96, recall: 0.76, 'f1-score': 0.85, support: 9717 },
      S: { precision: 0.05, recall: 0.40, 'f1-score': 0.09, support: 104 },
      V: { precision: 0.48, recall: 0.82, 'f1-score': 0.60, support: 1523 },
      F: { precision: 0.45, recall: 0.15, 'f1-score': 0.22, support: 383 },
      Q: { precision: 0.0, recall: 0.0, 'f1-score': 0.0, support: 4 },
      'macro avg': { precision: 0.388, recall: 0.426, 'f1-score': 0.372, support: 11731 },
    },
    confusion: [
      [7385, 800, 750, 780, 2],
      [40, 42, 20, 2, 0],
      [150, 24, 1249, 100, 0],
      [120, 10, 195, 58, 0],
      [4, 0, 0, 0, 0],
    ],
  },
  final_test: {
    macro_f1: 0.2855,
    accuracy: 0.7335,
    report: {
      N: { precision: 0.952, recall: 0.763, 'f1-score': 0.847, support: 40300 },
      S: { precision: 0.040, recall: 0.054, 'f1-score': 0.046, support: 1780 },
      V: { precision: 0.384, recall: 0.827, 'f1-score': 0.525, support: 3199 },
      F: { precision: 0.006, recall: 0.062, 'f1-score': 0.011, support: 387 },
      Q: { precision: 0.0, recall: 0.0, 'f1-score': 0.0, support: 7 },
      'macro avg': { precision: 0.2764, recall: 0.3412, 'f1-score': 0.2855, support: 45673 },
    },
    confusion: [
      [30734, 2297, 3645, 3560, 64],
      [1305, 96, 373, 5, 1],
      [167, 4, 2647, 381, 0],
      [124, 14, 225, 24, 0],
      [0, 0, 6, 1, 0],
    ],
  },
};

describe('ModelComparisonView Component Tests', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.includes('/api/phase2/models/1D-CNN')) {
          return Promise.resolve({
            ok: true,
            json: async () => mockModelDetailCNN,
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
        return Promise.resolve({ ok: true, json: async () => ({}) });
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders heading, subtitle, and dual-split overview table', async () => {
    render(<ModelComparisonView />);
    expect(screen.getByRole('heading', { level: 2, name: 'Model Comparison' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Model Generalization Overview')).toBeInTheDocument();
    });

    // Check all models present in table
    expect(screen.getAllByText('Random Forest').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1D-CNN').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Majority baseline').length).toBeGreaterThan(0);
    expect(screen.getAllByText('RR-only Logistic Regression').length).toBeGreaterThan(0);

    // Check metrics are formatted correctly
    expect(screen.getByText('0.3992')).toBeInTheDocument(); // DS1 Val RF
    expect(screen.getAllByText('0.3860').length).toBeGreaterThanOrEqual(1); // DS2 Test RF
    expect(screen.getAllByText('94.44%').length).toBeGreaterThanOrEqual(1); // DS2 Test Acc

  });

  it('renders 5-class table with canonical class labels and Macro Avg', async () => {
    render(<ModelComparisonView />);

    await waitFor(() => {
      expect(screen.getByText('5-Class Performance: Random Forest')).toBeInTheDocument();
    });

    // Both dual-split overview table and 5-class table are present
    const tables = screen.getAllByRole('table');
    expect(tables.length).toBe(2);


    // Verify support numbers for DS2 Test RF
    expect(screen.getByText('40,300')).toBeInTheDocument(); // N
    expect(screen.getByText('1,780')).toBeInTheDocument(); // S
    expect(screen.getByText('3,199')).toBeInTheDocument(); // V
    expect(screen.getByText('387')).toBeInTheDocument(); // F
    expect(screen.getByText('7')).toBeInTheDocument(); // Q
    expect(screen.getByText('45,673')).toBeInTheDocument(); // Total support

    // Check low-recall indicator for minority classes F and Q
    const lowRecallPills = screen.getAllByText(/⚠️ Low/i);
    expect(lowRecallPills.length).toBeGreaterThanOrEqual(2);
  });

  it('renders 5x5 confusion matrix with exact axis labels', async () => {
    render(<ModelComparisonView />);

    await waitFor(() => {
      expect(screen.getByText('Predicted class')).toBeInTheDocument();
      expect(screen.getByText('True class')).toBeInTheDocument();
    });

    // Check diagonal dominant cell: 40,143 N beats
    expect(screen.getByText('40.1k')).toBeInTheDocument();
  });

  it('toggles between raw counts and row-normalized recall in confusion matrix', async () => {
    render(<ModelComparisonView />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Raw Counts' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Row-Normalized Recall (%)' })).toBeInTheDocument();
    });

    // Default mode is raw counts: shows 40.1k
    expect(screen.getByText('40.1k')).toBeInTheDocument();

    // Toggle to normalized mode
    const normalizedBtn = screen.getByRole('button', { name: 'Row-Normalized Recall (%)' });
    fireEvent.click(normalizedBtn);

    // In normalized mode for RF N-N (40143 / 40300 = 99.6%):
    expect(screen.getByText('99.6%')).toBeInTheDocument();
    expect(screen.getByText('n=40.1k')).toBeInTheDocument();

    // Toggle back to raw counts
    const rawBtn = screen.getByRole('button', { name: 'Raw Counts' });
    fireEvent.click(rawBtn);
    expect(screen.getByText('40.1k')).toBeInTheDocument();
  });

  it('updates inspection status text when hovering over confusion matrix cells', async () => {
    render(<ModelComparisonView />);

    await waitFor(() => {
      expect(screen.getByText(/Hover over any matrix cell to inspect/i)).toBeInTheDocument();
    });

    // Find the cell with aria-label matching True N, Predicted N
    const nCell = screen.getByLabelText(/True N, Predicted N/i);
    expect(nCell).toBeInTheDocument();

    fireEvent.mouseEnter(nCell);
    expect(screen.getByText(/True: N/i)).toBeInTheDocument();
    expect(screen.getByText(/Predicted: N/i)).toBeInTheDocument();
    expect(screen.getByText(/Correct/i)).toBeInTheDocument();

    fireEvent.mouseLeave(nCell);
    expect(screen.getByText(/Hover over any matrix cell to inspect/i)).toBeInTheDocument();
  });

  it('switches selected model to 1D-CNN and updates detail view', async () => {
    render(<ModelComparisonView />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 3, name: /5-Class Performance: Random Forest/i })).toBeInTheDocument();
    });

    // Click on 1D-CNN tab
    const cnnTab = screen.getByRole('tab', { name: '1D-CNN' });
    fireEvent.click(cnnTab);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 3, name: /5-Class Performance: 1D-CNN/i })).toBeInTheDocument();
    });
  });

  it('switches between DS2 Test and DS1 Validation splits', async () => {
    render(<ModelComparisonView />);

    await waitFor(() => {
      expect(screen.getByText('DS2 Test Split')).toBeInTheDocument();
    });

    const valBtn = screen.getByRole('button', { name: 'DS1 Validation' });
    fireEvent.click(valBtn);

    expect(screen.getByText('DS1 Validation Split')).toBeInTheDocument();
  });

  it('handles fetch errors gracefully and provides retry button', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network error loading models'))
    );

    render(<ModelComparisonView />);

    await waitFor(() => {
      expect(screen.getByText('Error Loading Model Data')).toBeInTheDocument();
      expect(screen.getByText(/Network error loading models/i)).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });
});
