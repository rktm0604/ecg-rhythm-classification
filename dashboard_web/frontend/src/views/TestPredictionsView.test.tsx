import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TestPredictionsView } from './TestPredictionsView';
import { PredictionsResponse } from '../types';

const mockDefaultPredictions: PredictionsResponse = {
  model: 'Random Forest',
  total_matching: 45673,
  total_test_beats: 45673,
  matching_accuracy: 0.9444,
  matching_accuracy_pct: 94.44,
  matching_correct_count: 43134,
  limit: 1000,
  offset: 0,
  available_records: [
    '100', '103', '105', '111', '113', '117', '123', '200', '210', '212',
    '213', '214', '219', '221', '222', '228', '231', '232', '233', '234',
  ],
  available_classes: ['N', 'S', 'V', 'F', 'Q'],
  rows: [
    { record: '100', beat_index: 1, true_class: 'N', predicted_class: 'N', correct: true },
    { record: '100', beat_index: 2, true_class: 'N', predicted_class: 'N', correct: true },
    { record: '100', beat_index: 3, true_class: 'V', predicted_class: 'V', correct: true },
    { record: '100', beat_index: 4, true_class: 'S', predicted_class: 'N', correct: false },
    { record: '100', beat_index: 5, true_class: 'F', predicted_class: 'N', correct: false },
  ],
};

const mockQAllPredictions: PredictionsResponse = {
  model: 'Random Forest',
  total_matching: 7,
  total_test_beats: 45673,
  matching_accuracy: 0.0,
  matching_accuracy_pct: 0.00,
  matching_correct_count: 0,
  limit: 1000,
  offset: 0,
  available_records: [
    '100', '103', '105', '111', '113', '117', '123', '200', '210', '212',
    '213', '214', '219', '221', '222', '228', '231', '232', '233', '234',
  ],
  available_classes: ['N', 'S', 'V', 'F', 'Q'],
  rows: [
    { record: '213', beat_index: 140, true_class: 'Q', predicted_class: 'N', correct: false },
    { record: '213', beat_index: 141, true_class: 'Q', predicted_class: 'N', correct: false },
    { record: '213', beat_index: 142, true_class: 'Q', predicted_class: 'N', correct: false },
    { record: '214', beat_index: 300, true_class: 'Q', predicted_class: 'N', correct: false },
    { record: '214', beat_index: 301, true_class: 'Q', predicted_class: 'N', correct: false },
    { record: '228', beat_index: 80, true_class: 'Q', predicted_class: 'V', correct: false },
    { record: '228', beat_index: 81, true_class: 'Q', predicted_class: 'N', correct: false },
  ],
};

const mockQRecord100Predictions: PredictionsResponse = {
  model: 'Random Forest',
  total_matching: 0,
  total_test_beats: 45673,
  matching_accuracy: 0.0,
  matching_accuracy_pct: 0.00,
  matching_correct_count: 0,
  limit: 1000,
  offset: 0,
  available_records: [
    '100', '103', '105', '111', '113', '117', '123', '200', '210', '212',
    '213', '214', '219', '221', '222', '228', '231', '232', '233', '234',
  ],
  available_classes: ['N', 'S', 'V', 'F', 'Q'],
  rows: [],
};

const mockCNNPredictions: PredictionsResponse = {
  model: '1D-CNN',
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
    { record: '100', beat_index: 1, true_class: 'N', predicted_class: 'N', correct: true },
    { record: '100', beat_index: 2, true_class: 'N', predicted_class: 'S', correct: false },
  ],
};

describe('TestPredictionsView Component', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((urlStr: string) => {
        const url = new URL(urlStr, 'http://localhost');
        const model = url.searchParams.get('model');
        const trueClass = url.searchParams.get('true_class');
        const record = url.searchParams.get('record');

        if (trueClass === 'Q' && record === '100') {
          return Promise.resolve({
            ok: true,
            json: async () => mockQRecord100Predictions,
          });
        }
        if (trueClass === 'Q') {
          return Promise.resolve({
            ok: true,
            json: async () => mockQAllPredictions,
          });
        }
        if (model === '1D-CNN') {
          return Promise.resolve({
            ok: true,
            json: async () => mockCNNPredictions,
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => mockDefaultPredictions,
        });
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders title, filter controls, summary bar, and table', async () => {
    render(<TestPredictionsView />);

    expect(screen.getByRole('heading', { level: 2, name: 'Test Predictions' })).toBeInTheDocument();
    expect(screen.getByLabelText(/model/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/true class/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/record id/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/outcome/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reset/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('45,673 of 45,673')).toBeInTheDocument();
      expect(screen.getByText(/Accuracy over 45,673 matching beats:/i)).toBeInTheDocument();
      expect(screen.getByText(/94.44%/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /download all matching rows \(csv\)/i })).toBeInTheDocument();
    });

    // Check table headers and rows
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('Match Status')).toBeInTheDocument();
    expect(screen.getAllByText('Correct').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Incorrect').length).toBeGreaterThan(0);
  });

  it('filters by true_class = Q and returns exactly 7 rows', async () => {
    render(<TestPredictionsView />);

    await waitFor(() => {
      expect(screen.getByText('45,673 of 45,673')).toBeInTheDocument();
      expect(screen.getByText(/Accuracy over 45,673 matching beats:/i)).toBeInTheDocument();
      expect(screen.getByText(/94.44%/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /download all matching rows \(csv\)/i })).toBeInTheDocument();
    });

    const classSelect = screen.getByLabelText(/true class/i);
    fireEvent.change(classSelect, { target: { value: 'Q' } });

    await waitFor(() => {
      expect(screen.getByText('7 of 45,673')).toBeInTheDocument();
    });

    // Verify all 7 Q rows are rendered in table
    const qBadges = screen.getAllByText('Q');
    expect(qBadges.length).toBeGreaterThanOrEqual(7);

    // Verify records 213, 214, 228 are present
    expect(screen.getAllByText('213').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('214').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('228').length).toBeGreaterThanOrEqual(1);
  });

  it('returns 0 rows for true_class = Q and record = 100 while keeping filter controls fully active', async () => {
    render(<TestPredictionsView />);

    await waitFor(() => {
      expect(screen.getByText('45,673 of 45,673')).toBeInTheDocument();
      expect(screen.getByText(/Accuracy over 45,673 matching beats:/i)).toBeInTheDocument();
      expect(screen.getByText(/94.44%/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /download all matching rows \(csv\)/i })).toBeInTheDocument();
    });

    // Select True Class = Q
    const classSelect = screen.getByLabelText(/true class/i);
    fireEvent.change(classSelect, { target: { value: 'Q' } });

    await waitFor(() => {
      expect(screen.getByText('7 of 45,673')).toBeInTheDocument();
    });

    // Select Record = 100
    const recordSelect = screen.getByLabelText(/record id/i);
    fireEvent.change(recordSelect, { target: { value: '100' } });

    await waitFor(() => {
      expect(screen.getByText('0 of 45,673')).toBeInTheDocument();
    });

    // Empty state card is rendered
    expect(screen.getByText('No Matching Test Predictions Found')).toBeInTheDocument();
    expect(
      screen.getByText('No beats in Record 100 match true class "Q".')
    ).toBeInTheDocument();

    // Critical Requirement: Filter controls MUST remain rendered and fully active
    expect(screen.getByLabelText(/model/i)).toBeEnabled();
    expect(screen.getByLabelText(/true class/i)).toBeEnabled();
    expect(screen.getByLabelText(/record id/i)).toBeEnabled();
    expect(screen.getByLabelText(/outcome/i)).toBeEnabled();

    // Reset button inside filter card and clear button in zero-state card
    const resetBtn = screen.getByRole('button', { name: /reset/i });
    expect(resetBtn).toBeEnabled();

    // Click Reset to recover from zero matches
    fireEvent.click(resetBtn);

    await waitFor(() => {
      expect(screen.getByText('45,673 of 45,673')).toBeInTheDocument();
      expect(screen.getByText(/Accuracy over 45,673 matching beats:/i)).toBeInTheDocument();
      expect(screen.getByText(/94.44%/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /download all matching rows \(csv\)/i })).toBeInTheDocument();
    });

    expect(screen.queryByText('No Matching Test Predictions Found')).not.toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('filters by outcome (correct only vs incorrect only)', async () => {
    render(<TestPredictionsView />);

    await waitFor(() => {
      expect(screen.getByText('45,673 of 45,673')).toBeInTheDocument();
      expect(screen.getByText(/Accuracy over 45,673 matching beats:/i)).toBeInTheDocument();
      expect(screen.getByText(/94.44%/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /download all matching rows \(csv\)/i })).toBeInTheDocument();
    });

    const outcomeSelect = screen.getByLabelText(/outcome/i);

    // Select Correct Only
    fireEvent.change(outcomeSelect, { target: { value: 'correct' } });
    expect(screen.getAllByText('Correct').length).toBe(3);
    expect(screen.queryByText('Incorrect')).not.toBeInTheDocument();

    // Select Misclassifications Only
    fireEvent.change(outcomeSelect, { target: { value: 'incorrect' } });
    expect(screen.getAllByText('Incorrect').length).toBe(2);
    expect(screen.queryByText('Correct')).not.toBeInTheDocument();
  });

  it('switches model and fetches new predictions', async () => {
    render(<TestPredictionsView />);

    await waitFor(() => {
      expect(screen.getByText('45,673 of 45,673')).toBeInTheDocument();
      expect(screen.getByText(/Accuracy over 45,673 matching beats:/i)).toBeInTheDocument();
      expect(screen.getByText(/94.44%/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /download all matching rows \(csv\)/i })).toBeInTheDocument();
    });

    const modelSelect = screen.getByLabelText(/model/i);
    fireEvent.change(modelSelect, { target: { value: '1D-CNN' } });

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('model=1D-CNN'));
    });
  });

  it('supports pagination controls', async () => {
    // Generate 60 rows to test pagination
    const mockManyRows: PredictionsResponse = {
      model: 'Random Forest',
      total_matching: 60,
      total_test_beats: 45673,
      limit: 1000,
      offset: 0,
      available_records: ['100'],
      available_classes: ['N'],
      rows: Array.from({ length: 60 }, (_, i) => ({
        record: '100',
        beat_index: i + 1,
        true_class: 'N',
        predicted_class: 'N',
        correct: true,
      })),
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockManyRows,
      })
    );

    render(<TestPredictionsView />);

    await waitFor(() => {
      expect(screen.getByText('60 of 45,673')).toBeInTheDocument();
    });

    // Default page size is 50 -> page 1 shows 1 - 50 of 60
    expect(screen.getByText(/1 - 50/i)).toBeInTheDocument();
    expect(screen.getByTestId('page-indicator')).toHaveTextContent('Page 1 of 2');

    const nextBtn = screen.getByRole('button', { name: /next/i });
    expect(nextBtn).toBeEnabled();

    // Navigate to Page 2
    fireEvent.click(nextBtn);
    expect(screen.getByText(/51 - 60/i)).toBeInTheDocument();
    expect(screen.getByTestId('page-indicator')).toHaveTextContent('Page 2 of 2');

    // Change page size to 25
    const pageSizeSelect = screen.getByLabelText(/page size:/i);
    fireEvent.change(pageSizeSelect, { target: { value: '25' } });
    expect(screen.getByText(/1 - 25/i)).toBeInTheDocument();
    expect(screen.getByTestId('page-indicator')).toHaveTextContent('Page 1 of 3');
  });
});
