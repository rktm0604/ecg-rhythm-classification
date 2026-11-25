import {
  EcgAnalyzeResponse,
  EcgLikenessMetrics,
  RecommendationResponse,
  WavDecodeResponse,
} from '../types';
import { WavHeaderMetadata } from '../utils/wavParser';

export type EcgSessionStatus =
  | 'idle'
  | 'fileSelected'
  | 'decoding'
  | 'decoded'
  | 'reviewing'
  | 'analysing'
  | 'results'
  | 'error';

export interface EcgSessionState {
  status: EcgSessionStatus;
  step: 1 | 2 | 3 | 4 | 5;
  file: File | null;
  wavHeader: WavHeaderMetadata | null;
  model: 'Random Forest' | '1D-CNN';
  timelineMode: 'phase2_offline' | 'phase4_causal';
  channel: number;
  invertPolarity: boolean;
  fsOverride: number | null;
  decodeData: WavDecodeResponse | null;
  gateFailedDetails: (EcgLikenessMetrics & Record<string, any>) | null;
  peaks: number[];
  originalPeaks: number[];
  pastPeaks: number[][];
  futurePeaks: number[][];
  selectedPeakSample: number | null;
  resultsStale: boolean;
  analyzeData: EcgAnalyzeResponse | null;
  recommendation: RecommendationResponse | null;
  urgentSymptoms: string[];
  nonurgentSymptoms: string[];
  error: string | null;
  reloadNotice: string | null;
}

export const initialEcgSessionState: EcgSessionState = {
  status: 'idle',
  step: 1,
  file: null,
  wavHeader: null,
  model: 'Random Forest',
  timelineMode: 'phase2_offline',
  channel: 0,
  invertPolarity: false,
  fsOverride: null,
  decodeData: null,
  gateFailedDetails: null,
  peaks: [],
  originalPeaks: [],
  pastPeaks: [],
  futurePeaks: [],
  selectedPeakSample: null,
  resultsStale: false,
  analyzeData: null,
  recommendation: null,
  urgentSymptoms: [],
  nonurgentSymptoms: [],
  error: null,
  reloadNotice: null,
};

export type EcgSessionAction =
  | { type: 'SELECT_FILE'; file: File; wavHeader: WavHeaderMetadata }
  | { type: 'REMOVE_FILE' }
  | { type: 'SET_MODEL'; model: 'Random Forest' | '1D-CNN' }
  | { type: 'SET_TIMELINE'; timelineMode: 'phase2_offline' | 'phase4_causal' }
  | { type: 'SET_SIGNAL_CONTROLS'; channel?: number; invertPolarity?: boolean; fsOverride?: number | null }
  | { type: 'SET_STEP'; step: 1 | 2 | 3 | 4 | 5 }
  | { type: 'START_DECODE' }
  | { type: 'DECODE_SUCCESS'; decodeData: WavDecodeResponse }
  | { type: 'DECODE_GATE_FAILED'; decodeData: WavDecodeResponse; gateFailedDetails: EcgLikenessMetrics & Record<string, any> }
  | { type: 'START_ANALYSE' }
  | { type: 'ANALYSE_SUCCESS'; analyzeData: EcgAnalyzeResponse; preserveEditedPeaks?: boolean; targetStep?: 2 | 3 | 4 | 5 }
  | { type: 'SET_ERROR'; error: string }
  | { type: 'SET_RELOAD_NOTICE'; notice: string | null }
  | { type: 'SELECT_PEAK'; sample: number | null }
  | { type: 'ADD_PEAK'; sample: number }
  | { type: 'REMOVE_PEAK'; sample: number }
  | { type: 'UNDO_PEAK' }
  | { type: 'REDO_PEAK' }
  | { type: 'RESET_PEAKS' }
  | { type: 'TOGGLE_URGENT_SYMPTOM'; id: string }
  | { type: 'TOGGLE_NONURGENT_SYMPTOM'; id: string }
  | { type: 'SET_RECOMMENDATION'; recommendation: RecommendationResponse }
  | { type: 'RESET' };

export function countPeakEdits(original: number[], current: number[]): number {
  const origSet = new Set(original);
  const currSet = new Set(current);
  let edits = 0;
  for (const p of origSet) {
    if (!currSet.has(p)) edits++;
  }
  for (const p of currSet) {
    if (!origSet.has(p)) edits++;
  }
  return edits;
}

export function ecgSessionReducer(
  state: EcgSessionState,
  action: EcgSessionAction
): EcgSessionState {
  switch (action.type) {
    case 'SELECT_FILE':
      return {
        ...state,
        status: 'fileSelected',
        file: action.file,
        wavHeader: action.wavHeader,
        channel: 0,
        invertPolarity: false,
        fsOverride: null,
        decodeData: null,
        gateFailedDetails: null,
        peaks: [],
        originalPeaks: [],
        pastPeaks: [],
        futurePeaks: [],
        selectedPeakSample: null,
        resultsStale: false,
        analyzeData: null,
        recommendation: null,
        urgentSymptoms: [],
        nonurgentSymptoms: [],
        error: null,
        reloadNotice: null,
      };

    case 'REMOVE_FILE':
    case 'RESET':
      return {
        ...initialEcgSessionState,
        model: state.model,
        timelineMode: state.timelineMode,
      };

    case 'SET_MODEL':
      return { ...state, model: action.model };

    case 'SET_TIMELINE':
      return { ...state, timelineMode: action.timelineMode };

    case 'SET_SIGNAL_CONTROLS':
      return {
        ...state,
        channel: action.channel !== undefined ? action.channel : state.channel,
        invertPolarity:
          action.invertPolarity !== undefined ? action.invertPolarity : state.invertPolarity,
        fsOverride: action.fsOverride !== undefined ? action.fsOverride : state.fsOverride,
      };

    case 'SET_STEP':
      return {
        ...state,
        step: action.step,
        status: action.step === 3 && state.status === 'decoded' ? 'reviewing' : state.status,
      };

    case 'START_DECODE':
      return {
        ...state,
        status: 'decoding',
        error: null,
        gateFailedDetails: null,
      };

    case 'DECODE_SUCCESS':
      return {
        ...state,
        status: 'decoded',
        decodeData: action.decodeData,
        gateFailedDetails: null,
        step: 2,
      };

    case 'DECODE_GATE_FAILED':
      return {
        ...state,
        status: 'error',
        decodeData: action.decodeData,
        gateFailedDetails: action.gateFailedDetails,
        analyzeData: null,
        step: 2,
      };

    case 'START_ANALYSE':
      return {
        ...state,
        status: 'analysing',
        error: null,
      };

    case 'ANALYSE_SUCCESS': {
      const detected = action.analyzeData.beats.map((b) => b.r_peak_sample);
      const nextPeaks = action.preserveEditedPeaks ? state.peaks : detected;
      const nextOriginal = action.preserveEditedPeaks ? state.originalPeaks : detected;
      return {
        ...state,
        status: 'results',
        analyzeData: action.analyzeData,
        recommendation: action.analyzeData.recommendation || null,
        peaks: nextPeaks,
        originalPeaks: nextOriginal,
        pastPeaks: action.preserveEditedPeaks ? state.pastPeaks : [],
        futurePeaks: action.preserveEditedPeaks ? state.futurePeaks : [],
        selectedPeakSample: nextPeaks.length > 0 ? nextPeaks[0] : null,
        resultsStale: false,
        urgentSymptoms: [],
        nonurgentSymptoms: [],
        step: action.targetStep ?? state.step,
      };
    }

    case 'SET_ERROR':
      return {
        ...state,
        status: 'error',
        error: action.error,
      };

    case 'SET_RELOAD_NOTICE':
      return {
        ...state,
        reloadNotice: action.notice,
      };

    case 'SELECT_PEAK':
      return {
        ...state,
        selectedPeakSample: action.sample,
      };

    case 'ADD_PEAK': {
      if (state.peaks.includes(action.sample)) return state;
      const next = [...state.peaks, action.sample].sort((a, b) => a - b);
      return {
        ...state,
        status: 'reviewing',
        pastPeaks: [...state.pastPeaks, state.peaks],
        futurePeaks: [],
        peaks: next,
        selectedPeakSample: action.sample,
        resultsStale: state.analyzeData !== null,
      };
    }

    case 'REMOVE_PEAK': {
      if (!state.peaks.includes(action.sample)) return state;
      const next = state.peaks.filter((p) => p !== action.sample);
      return {
        ...state,
        status: 'reviewing',
        pastPeaks: [...state.pastPeaks, state.peaks],
        futurePeaks: [],
        peaks: next,
        selectedPeakSample: next.length > 0 ? next[0] : null,
        resultsStale: state.analyzeData !== null,
      };
    }

    case 'UNDO_PEAK': {
      if (state.pastPeaks.length === 0) return state;
      const prev = state.pastPeaks[state.pastPeaks.length - 1];
      return {
        ...state,
        status: 'reviewing',
        pastPeaks: state.pastPeaks.slice(0, -1),
        futurePeaks: [state.peaks, ...state.futurePeaks],
        peaks: prev,
        resultsStale: state.analyzeData !== null,
      };
    }

    case 'REDO_PEAK': {
      if (state.futurePeaks.length === 0) return state;
      const next = state.futurePeaks[0];
      return {
        ...state,
        status: 'reviewing',
        pastPeaks: [...state.pastPeaks, state.peaks],
        futurePeaks: state.futurePeaks.slice(1),
        peaks: next,
        resultsStale: state.analyzeData !== null,
      };
    }

    case 'RESET_PEAKS': {
      return {
        ...state,
        status: 'reviewing',
        pastPeaks: [...state.pastPeaks, state.peaks],
        futurePeaks: [],
        peaks: [...state.originalPeaks],
        resultsStale: state.analyzeData !== null && countPeakEdits(state.originalPeaks, state.originalPeaks) > 0 ? true : false,
      };
    }

    case 'TOGGLE_URGENT_SYMPTOM':
      return {
        ...state,
        urgentSymptoms: state.urgentSymptoms.includes(action.id)
          ? state.urgentSymptoms.filter((s) => s !== action.id)
          : [...state.urgentSymptoms, action.id],
      };

    case 'TOGGLE_NONURGENT_SYMPTOM':
      return {
        ...state,
        nonurgentSymptoms: state.nonurgentSymptoms.includes(action.id)
          ? state.nonurgentSymptoms.filter((s) => s !== action.id)
          : [...state.nonurgentSymptoms, action.id],
      };

    case 'SET_RECOMMENDATION':
      return {
        ...state,
        recommendation: action.recommendation,
      };

    default:
      return state;
  }
}
