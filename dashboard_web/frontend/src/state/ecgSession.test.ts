import { describe, it, expect } from 'vitest';
import {
  ecgSessionReducer,
  initialEcgSessionState,
  countPeakEdits,
  EcgSessionState,
} from './ecgSession';

describe('ecgSession State Machine (R3-5)', () => {
  it('SELECT_FILE clears downstream decode/analyze/peaks/stale state', () => {
    const dirtyState: any = {
      ...initialEcgSessionState,
      status: 'results',
      step: 4,
      peaks: [100, 400],
      originalPeaks: [100, 400],
      resultsStale: true,
      analyzeData: { filename: 'old.wav', beats: [] },
      recommendation: { tier_id: 'T1' },
    };

    const newFile = new File(['abc'], 'new.wav', { type: 'audio/wav' });
    const next = ecgSessionReducer(dirtyState, {
      type: 'SELECT_FILE',
      file: newFile,
      wavHeader: { valid: true, filename: 'new.wav', sizeBytes: 3 },
    });

    expect(next.status).toBe('fileSelected');
    expect(next.file).toBe(newFile);
    expect(next.analyzeData).toBeNull();
    expect(next.recommendation).toBeNull();
    expect(next.peaks).toEqual([]);
    expect(next.resultsStale).toBe(false);
  });

  it('ADD_PEAK, REMOVE_PEAK, UNDO_PEAK, REDO_PEAK manage history and mark resultsStale', () => {
    let state: EcgSessionState = {
      ...initialEcgSessionState,
      status: 'results',
      peaks: [300, 600, 900],
      originalPeaks: [300, 600, 900],
      analyzeData: { filename: 'test.wav', beats: [] } as any,
    };

    // Add peak
    state = ecgSessionReducer(state, { type: 'ADD_PEAK', sample: 450 });
    expect(state.peaks).toEqual([300, 450, 600, 900]);
    expect(state.resultsStale).toBe(true);
    expect(countPeakEdits(state.originalPeaks, state.peaks)).toBe(1);

    // Undo
    state = ecgSessionReducer(state, { type: 'UNDO_PEAK' });
    expect(state.peaks).toEqual([300, 600, 900]);
    expect(state.futurePeaks.length).toBe(1);

    // Redo
    state = ecgSessionReducer(state, { type: 'REDO_PEAK' });
    expect(state.peaks).toEqual([300, 450, 600, 900]);

    // Remove
    state = ecgSessionReducer(state, { type: 'REMOVE_PEAK', sample: 600 });
    expect(state.peaks).toEqual([300, 450, 900]);
    expect(countPeakEdits(state.originalPeaks, state.peaks)).toBe(2);
  });
});
