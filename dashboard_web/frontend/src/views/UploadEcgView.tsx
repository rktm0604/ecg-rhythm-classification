import React, { useState, useEffect, useRef } from 'react';
import {
  UploadCloud,
  AlertTriangle,
  RotateCcw,
  Printer,
  Download,
  ChevronRight,
  ChevronLeft,
  ShieldAlert,
  Info,
  Lock,
  Copy,
  Check,
  Table,
  LayoutGrid,
} from 'lucide-react';
import {
  EcgAnalyzeResponse,
  EcgBeatItem,
  EcgLikenessMetrics,
  DemoWavInfo,
  RecommendationResponse,
  WavDecodeResponse,
} from '../types';
import { fmt } from '../utils/formatters';
import { parseWavHeader, WavHeaderMetadata } from '../utils/wavParser';
import { countPeakEdits } from '../state/ecgSession';
import {
  Stepper,
  DropZone,
  DropZoneState,
  FileChip,
  RadioCardGroup,
  Gauge,
  InlineAlert,
  Accordion,
  EcgViewer,
  StepFooter,
  MetricTile,
  LevelBadge,
  ClassChip,
  BeatCard,
  Drawer,
} from '../components/shared';
import './UploadEcgView.css';

export interface UploadEcgViewProps {
  onOpenBeatInCheckHeartbeat?: (beat: EcgBeatItem, model: string, mode: string) => void;
}

export const UploadEcgView: React.FC<UploadEcgViewProps> = ({ onOpenBeatInCheckHeartbeat }) => {
  // Stepper state (1 to 5)
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Configuration options
  const [model, setModel] = useState<'Random Forest' | '1D-CNN'>('Random Forest');
  const [timelineMode, setTimelineMode] = useState<'phase2_offline' | 'phase4_causal'>('phase2_offline');

  // File and Demo states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [wavHeader, setWavHeader] = useState<WavHeaderMetadata | null>(null);
  const [dropZoneState, setDropZoneState] = useState<DropZoneState>('idle');
  const [dropZoneError, setDropZoneError] = useState<string | undefined>(undefined);
  const [demoList, setDemoList] = useState<DemoWavInfo[]>([]);
  const [modelF1s, setModelF1s] = useState<{ rf?: number; cnn?: number }>({});
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Signal Controls (Step 2)
  const [selectedChannel, setSelectedChannel] = useState<number>(0);
  const [invertPolarity, setInvertPolarity] = useState<boolean>(false);
  const [fsOverride, setFsOverride] = useState<number | null>(null);
  const [gateFailedDetails, setGateFailedDetails] = useState<
    (EcgLikenessMetrics & Record<string, any>) | null
  >(null);

  // Analysis result states
  const [decodeData, setDecodeData] = useState<WavDecodeResponse | null>(null);
  const [analyzeData, setAnalyzeData] = useState<EcgAnalyzeResponse | null>(null);

  // R-Peak Review (Step 3) editable peaks & history
  const [detectedPeaks, setDetectedPeaks] = useState<number[]>([]);
  const [originalPeaks, setOriginalPeaks] = useState<number[]>([]);
  const [pastPeaks, setPastPeaks] = useState<number[][]>([]);
  const [futurePeaks, setFuturePeaks] = useState<number[][]>([]);
  const [selectedPeakSample, setSelectedPeakSample] = useState<number | null>(null);
  const [resultsStale, setResultsStale] = useState<boolean>(false);
  const [stageLog, setStageLog] = useState<string[]>([]);
  const [reloadNotice, setReloadNotice] = useState<string | null>(null);

  // Beat Tape selection & Step 4 dashboard controls
  const [selectedBeatIdx, setSelectedBeatIdx] = useState<number>(0);
  const [isBeatDrawerOpen, setIsBeatDrawerOpen] = useState<boolean>(false);
  const [step4ViewMode, setStep4ViewMode] = useState<'strip' | 'table'>('strip');
  const [filterClass, setFilterClass] = useState<string>('ALL');
  const [filterLevel, setFilterLevel] = useState<string>('ALL');
  const [filterFlaggedOnly, setFilterFlaggedOnly] = useState<boolean>(false);
  const beatStripRef = useRef<HTMLDivElement>(null);

  // Step 5: Symptom Checklist & Export controls
  const [urgentSymptoms, setUrgentSymptoms] = useState<string[]>([]);
  const [nonurgentSymptoms, setNonurgentSymptoms] = useState<string[]>([]);
  const [recommendation, setRecommendation] = useState<RecommendationResponse | null>(null);
  const [isUpdatingRec, setIsUpdatingRec] = useState<boolean>(false);
  const [recError, setRecError] = useState<string | null>(null);
  const [includeSignalInJson, setIncludeSignalInJson] = useState<boolean>(false);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);

  // Fetch demo recordings list & phase 2 macro-F1 metrics on mount
  useEffect(() => {
    fetch('/api/wav/demo/list')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setDemoList(data);
        } else {
          setDemoList([]);
        }
      })
      .catch(() => setDemoList([]));

    fetch('/api/phase2/summary')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.comparisons)) {
          const rf = data.comparisons.find(
            (c: any) => c.split === 'DS2 final test' && c.model === 'Random Forest'
          );
          const cnn = data.comparisons.find(
            (c: any) => c.split === 'DS2 final test' && c.model === '1D-CNN'
          );
          setModelF1s({
            rf: rf ? Number(rf.macro_f1) : undefined,
            cnn: cnn ? Number(cnn.macro_f1) : undefined,
          });
        }
      })
      .catch(() => {});
  }, []);

  // Client-side RIFF WAV header parsing on file selection
  const handleFileSelected = async (file: File) => {
    setDropZoneState('reading');
    setDropZoneError(undefined);
    setErrorMsg(null);
    setGateFailedDetails(null);

    const meta = await parseWavHeader(file);
    if (!meta.valid) {
      setSelectedFile(null);
      setWavHeader(null);
      setDropZoneState('invalid');
      setDropZoneError(meta.error || 'Invalid WAV file');
      return;
    }

    setSelectedFile(file);
    setWavHeader(meta);
    setDropZoneState('selected');
    setSelectedChannel(0);
    setInvertPolarity(false);
    setFsOverride(null);
    setDecodeData(null);
    setAnalyzeData(null);
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setWavHeader(null);
    setDropZoneState('idle');
    setDropZoneError(undefined);
    setDecodeData(null);
    setAnalyzeData(null);
    setGateFailedDetails(null);
    setErrorMsg(null);
  };

  // Load a demo recording from the server
  const handleSelectDemo = async (demoId: string) => {
    setIsLoading(true);
    setDropZoneState('reading');
    setErrorMsg(null);
    setGateFailedDetails(null);
    try {
      const res = await fetch(`/api/wav/demo/${demoId}`);
      if (!res.ok) {
        throw new Error(`Failed to load demo recording (${res.status})`);
      }
      const blob = await res.blob();
      const demoFile = new File([blob], `${demoId}.wav`, { type: 'audio/wav' });
      const meta = await parseWavHeader(demoFile);
      setSelectedFile(demoFile);
      setWavHeader(meta.valid ? meta : {
        valid: true,
        filename: demoFile.name,
        sizeBytes: demoFile.size,
        sampleRate: 360,
        channels: 1,
        bitDepth: 16,
        durationSec: 10.0,
      });
      setDropZoneState('selected');
      setSelectedChannel(0);
      setInvertPolarity(false);
      setFsOverride(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error loading demo audio';
      setErrorMsg(message);
      setDropZoneState('invalid');
      setDropZoneError(message);
    } finally {
      setIsLoading(false);
    }
  };

  // Run initial intake & analysis (optionally with updated Step 2 controls)
  const handleAnalyzeFile = async (overrides?: {
    channel?: number;
    invert?: boolean;
    fs?: number | null;
  }) => {
    if (!selectedFile) {
      setErrorMsg('Please select a WAV file or click a demo sample first.');
      return;
    }

    const ch = overrides?.channel !== undefined ? overrides.channel : selectedChannel;
    const inv = overrides?.invert !== undefined ? overrides.invert : invertPolarity;
    const fsOv = overrides?.fs !== undefined ? overrides.fs : fsOverride;

    setIsLoading(true);
    setErrorMsg(null);
    setGateFailedDetails(null);

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('model', model);
    formData.append('timeline_mode', timelineMode);
    formData.append('channel', String(ch));
    formData.append('invert_polarity', String(inv));
    if (fsOv !== null && fsOv > 0) {
      formData.append('fs_override', String(fsOv));
    }

    try {
      // 1. Decode & Verify ECG likeness
      const decodeRes = await fetch('/api/wav/decode', {
        method: 'POST',
        body: formData,
      });

      const decodeJson = await decodeRes.json();
      if (!decodeRes.ok) {
        const errCode = decodeJson.error?.code;
        const errDetails = decodeJson.error?.details;
        if (errCode === 'SIGNAL_NOT_ECG' && errDetails) {
          setGateFailedDetails(errDetails);
          setDecodeData({
            valid: false,
            filename: selectedFile.name,
            original_sample_rate: errDetails.original_sample_rate || wavHeader?.sampleRate || 360,
            header_sample_rate: errDetails.header_sample_rate || wavHeader?.sampleRate || 360,
            target_sample_rate: 360,
            original_duration_seconds: errDetails.original_duration_seconds || wavHeader?.durationSec || 10,
            channels: errDetails.channels || wavHeader?.channels || 1,
            selected_channel: ch,
            bit_depth: errDetails.bit_depth || wavHeader?.bitDepth || 16,
            polarity_inverted: inv,
            suggested_invert_polarity: Boolean(errDetails.suggested_invert_polarity),
            num_samples_original: errDetails.num_samples_original || 0,
            num_samples_resampled: 0,
            ecg_likeness: errDetails,
            resampled_signal: [],
          });
          setAnalyzeData(null);
          setCurrentStep(2);
          return;
        }
        const detail = decodeJson.error?.message || decodeJson.detail || 'WAV validation failed';
        throw new Error(detail);
      }
      setDecodeData(decodeJson);

      // 2. Full Multi-Beat Rhythm Analysis
      const analyzeRes = await fetch('/api/ecg/analyze', {
        method: 'POST',
        body: formData,
      });

      const analyzeJson = await analyzeRes.json();
      if (!analyzeRes.ok) {
        const detail = analyzeJson.error?.message || analyzeJson.detail || 'ECG rhythm analysis failed';
        throw new Error(detail);
      }

      setAnalyzeData(analyzeJson);
      const peaks = analyzeJson.beats.map((b: EcgBeatItem) => b.r_peak_sample);
      setDetectedPeaks(peaks);
      setOriginalPeaks(peaks);
      setPastPeaks([]);
      setFuturePeaks([]);
      setSelectedPeakSample(peaks.length > 0 ? peaks[0] : null);
      setResultsStale(false);
      setStageLog(analyzeJson.stage_log || []);
      setRecommendation(analyzeJson.recommendation || null);
      setUrgentSymptoms([]);
      setNonurgentSymptoms([]);
      setRecError(null);
      setSelectedBeatIdx(0);
      setCurrentStep(2); // Advance to Step 2
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to analyze ECG recording.';
      setErrorMsg(message);
    } finally {
      setIsLoading(false);
    }
  };

  // Check URL hash on mount for reload notice
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash;
      if (/^#upload\/step-[2-5]$/.test(hash) && !selectedFile) {
        setReloadNotice('Your file is not stored, so please add it again.');
        window.location.hash = '#upload/step-1';
      }
    }
  }, []);

  // Sync document.title and URL hash on step change
  useEffect(() => {
    const titles: Record<number, string> = {
      1: 'Add file',
      2: 'Check signal',
      3: 'Review R-peaks',
      4: 'Results',
      5: 'Next steps',
    };
    if (typeof document !== 'undefined') {
      document.title = `Step ${currentStep}: ${titles[currentStep] || 'Upload ECG'} — ECG Rhythm Classification`;
    }
    if (typeof window !== 'undefined') {
      window.location.hash = `#upload/step-${currentStep}`;
    }
  }, [currentStep]);

  // Step 3 Peak Editor Handlers with Undo/Redo & Stale tracking
  const handleAddPeak = (sample: number) => {
    if (detectedPeaks.includes(sample)) return;
    setPastPeaks((prev) => [...prev, detectedPeaks]);
    setFuturePeaks([]);
    const next = [...detectedPeaks, sample].sort((a, b) => a - b);
    setDetectedPeaks(next);
    setSelectedPeakSample(sample);
    if (analyzeData) setResultsStale(true);
  };

  const handleRemovePeak = (peakSample: number) => {
    if (!detectedPeaks.includes(peakSample)) return;
    setPastPeaks((prev) => [...prev, detectedPeaks]);
    setFuturePeaks([]);
    const next = detectedPeaks.filter((p) => p !== peakSample);
    setDetectedPeaks(next);
    setSelectedPeakSample(next.length > 0 ? next[0] : null);
    if (analyzeData) setResultsStale(true);
  };

  const handleUndoPeak = () => {
    if (pastPeaks.length === 0) return;
    const prevPeaks = pastPeaks[pastPeaks.length - 1];
    setPastPeaks((prev) => prev.slice(0, -1));
    setFuturePeaks((prev) => [detectedPeaks, ...prev]);
    setDetectedPeaks(prevPeaks);
    if (analyzeData) setResultsStale(true);
  };

  const handleRedoPeak = () => {
    if (futurePeaks.length === 0) return;
    const nextPeaks = futurePeaks[0];
    setPastPeaks((prev) => [...prev, detectedPeaks]);
    setFuturePeaks((prev) => prev.slice(1));
    setDetectedPeaks(nextPeaks);
    if (analyzeData) setResultsStale(true);
  };

  const handleResetPeaks = () => {
    setPastPeaks((prev) => [...prev, detectedPeaks]);
    setFuturePeaks([]);
    setDetectedPeaks([...originalPeaks]);
    setResultsStale(false);
  };

  const handleReanalyzeWithPeaks = async (targetStep: number = 4) => {
    if (!selectedFile) return;
    setIsLoading(true);
    setErrorMsg(null);

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('model', model);
    formData.append('timeline_mode', timelineMode);
    formData.append('channel', String(selectedChannel));
    formData.append('invert_polarity', String(invertPolarity));
    if (fsOverride !== null && fsOverride > 0) {
      formData.append('fs_override', String(fsOverride));
    }
    formData.append('custom_peaks', JSON.stringify(detectedPeaks));

    try {
      const analyzeRes = await fetch('/api/ecg/analyze', {
        method: 'POST',
        body: formData,
      });
      const analyzeJson = await analyzeRes.json();
      if (!analyzeRes.ok) {
        const detail = analyzeJson.error?.message || analyzeJson.detail || 'ECG rhythm analysis failed';
        throw new Error(detail);
      }
      setAnalyzeData(analyzeJson);
      setStageLog(analyzeJson.stage_log || []);
      setRecommendation(analyzeJson.recommendation || null);
      setResultsStale(false);
      setSelectedBeatIdx(0);
      setCurrentStep(targetStep);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to re-analyse beats.';
      setErrorMsg(message);
    } finally {
      setIsLoading(false);
    }
  };

  // Step 5: Symptom Toggles
  const handleToggleUrgentSymptom = (symId: string) => {
    setUrgentSymptoms((prev) =>
      prev.includes(symId) ? prev.filter((s) => s !== symId) : [...prev, symId]
    );
  };

  const handleToggleNonurgentSymptom = (symId: string) => {
    setNonurgentSymptoms((prev) =>
      prev.includes(symId) ? prev.filter((s) => s !== symId) : [...prev, symId]
    );
  };

  // Debounced 150 ms re-evaluation on symptom changes
  useEffect(() => {
    if (!analyzeData) return;
    const timer = setTimeout(async () => {
      setIsUpdatingRec(true);
      setRecError(null);
      try {
        const res = await fetch('/api/recommend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            summary: analyzeData.rhythm_summary,
            symptoms: {
              urgent: urgentSymptoms,
              nonurgent: nonurgentSymptoms,
            },
            beats: analyzeData.beats,
            model_name: analyzeData.model_name,
          }),
        });
        if (!res.ok) {
          throw new Error(`Failed to update recommendations (HTTP ${res.status})`);
        }
        const data = await res.json();
        setRecommendation(data);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error updating recommendation';
        setRecError(msg);
      } finally {
        setIsUpdatingRec(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [urgentSymptoms, nonurgentSymptoms, analyzeData]);

  // Reset entire flow
  const handleResetFlow = () => {
    setCurrentStep(1);
    setSelectedFile(null);
    setWavHeader(null);
    setDropZoneState('idle');
    setDropZoneError(undefined);
    setDecodeData(null);
    setAnalyzeData(null);
    setGateFailedDetails(null);
    setSelectedChannel(0);
    setInvertPolarity(false);
    setFsOverride(null);
    setDetectedPeaks([]);
    setOriginalPeaks([]);
    setUrgentSymptoms([]);
    setNonurgentSymptoms([]);
    setRecommendation(null);
    setRecError(null);
    setErrorMsg(null);
  };

  const rfBadge = modelF1s.rf !== undefined ? `Macro-F1 ${fmt.score(modelF1s.rf)}` : 'Primary Model';
  const cnnBadge = modelF1s.cnn !== undefined ? `Macro-F1 ${fmt.score(modelF1s.cnn)}` : 'Deep Learning';

  return (
    <div className="upload-view-container">
      {/* Header */}
      <header className="upload-header">
        <div className="upload-header-top">
          <h2>
            <UploadCloud size={28} aria-hidden="true" /> Upload ECG (WAV) Pipeline
          </h2>
          <span className="privacy-pill">
            <Lock size={13} aria-hidden="true" /> Processed in memory. Nothing is stored.
          </span>
        </div>
        <p>
          Stateless 5-step single-lead ECG audio analyzer with automated 360 Hz resampling,
          Pan-Tompkins R-peak detection, multi-beat rhythm screening, and plain-language guidance.
        </p>
      </header>

      {/* Shared 5-Step Stepper */}
      <Stepper
        currentStep={currentStep}
        maxCompletedStep={analyzeData ? 5 : decodeData ? 2 : 1}
        onSelectStep={(s) => {
          if (s === 1 || (s === 2 && decodeData) || analyzeData) {
            setCurrentStep(s);
          }
        }}
      />

      {/* Reload Notice */}
      {reloadNotice && (
        <InlineAlert severity="info" title="Session Reset">
          {reloadNotice}
        </InlineAlert>
      )}

      {/* Stale Results Banner */}
      {resultsStale && currentStep >= 3 && (
        <InlineAlert
          severity="warning"
          title="Peaks changed. Re-run the analysis"
          action={
            <button
              type="button"
              className="btn-secondary"
              onClick={() => handleReanalyzeWithPeaks(currentStep)}
              disabled={isLoading}
            >
              Re-run analysis
            </button>
          }
        >
          You edited the R-peak markers. Re-run the analysis to update beat classifications and guidance.
        </InlineAlert>
      )}

      {/* Error Banner */}
      {errorMsg && (
        <InlineAlert severity="error" title="Action Required">
          {errorMsg}
        </InlineAlert>
      )}

      {/* Two-Column Frame: Main Content + Sticky 320px Session Summary Rail */}
      <div className="upload-two-col-layout">
        <div className="upload-main-column">
          {/* STEP 1: ADD FILE */}
          {currentStep === 1 && (
            <section className="upload-card" aria-labelledby="step1-title">
              <h3 id="step1-title" style={{ fontFamily: 'var(--font-heading)', fontSize: '20px', margin: 0 }}>
                Step 1: Add file
              </h3>
              <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)', margin: 0 }}>
                Add an uncompressed WAV ECG recording (5.0 to 60.0 s, 100 Hz to 48 kHz, max 10 MB).
                Header metadata is checked immediately in your browser before any upload.
              </p>

              {/* 5-State DropZone + Immediate FileChip */}
              <DropZone
                state={dropZoneState}
                errorMessage={dropZoneError}
                onFileSelected={handleFileSelected}
                selectedContent={
                  selectedFile && wavHeader ? (
                    <FileChip
                      filename={wavHeader.filename}
                      sizeBytes={wavHeader.sizeBytes}
                      durationSec={wavHeader.durationSec}
                      sampleRateHz={wavHeader.sampleRate}
                      channels={wavHeader.channels}
                      bitDepth={wavHeader.bitDepth}
                      onReplace={() => {
                        setDropZoneState('idle');
                        setSelectedFile(null);
                      }}
                      onRemove={handleRemoveFile}
                    />
                  ) : undefined
                }
              />

              {/* Demo Recordings (Non-Diagnostic Names) */}
              <div>
                <span className="section-micro-label">Or try a MIT-BIH demo recording:</span>
                <div className="demo-chips-container">
                  {Array.isArray(demoList) &&
                    demoList.map((demo) => (
                      <button
                        type="button"
                        key={demo.id}
                        className="demo-chip"
                        onClick={() => handleSelectDemo(demo.id)}
                        disabled={isLoading}
                      >
                        ▶ {demo.label}
                      </button>
                    ))}
                </div>
              </div>

              {/* Model & Experiment RadioCardGroups (No native selects) */}
              <div className="upload-radiogroups-stack">
                <RadioCardGroup
                  name="ecg-model"
                  legend="Inference Model"
                  value={model}
                  onChange={setModel}
                  options={[
                    {
                      value: 'Random Forest',
                      title: 'Random Forest',
                      badge: rfBadge,
                      description: 'Interpretable tree ensemble using beat morphology and RR intervals.',
                    },
                    {
                      value: '1D-CNN',
                      title: '1D-CNN',
                      badge: cnnBadge,
                      description: 'Convolutional neural network operating directly on normalized waveform.',
                    },
                  ]}
                />

                <RadioCardGroup
                  name="ecg-timeline"
                  legend="Experiment Mode"
                  value={timelineMode}
                  onChange={setTimelineMode}
                  options={[
                    {
                      value: 'phase2_offline',
                      title: 'Offline (Recommended)',
                      badge: 'R-90 .. R+109',
                      description: 'Uses waveform and beats before and after each R-peak (302.8 ms lookahead).',
                    },
                    {
                      value: 'phase4_causal',
                      title: 'Causal',
                      badge: 'R-199 .. R',
                      description: 'Uses only past signal and past RR intervals (0 ms lookahead).',
                    },
                  ]}
                />
              </div>

              {/* Collapsible Guide: What file do I need? */}
              <Accordion title="What file do I need?">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', lineHeight: 1.5 }}>
                  <p style={{ margin: 0 }}>
                    This analyzer expects an <strong>ECG waveform stored as a WAV audio file</strong> (not a stethoscope heart-sound recording).
                  </p>
                  <ul style={{ margin: 0, paddingLeft: '20px' }}>
                    <li><strong>Example 1 (Supported):</strong> Single-lead ECG exported at 360 Hz or 500 Hz as 16-bit PCM WAV.</li>
                    <li><strong>Example 2 (Supported):</strong> Two-lead wearable WAV exported at 44,100 Hz (channel selectable in Step 2).</li>
                    <li><strong>Example 3 (Rejected):</strong> MP3 audio, microphone voice recordings, or acoustic phonocardiogram (heart-sound) clips.</li>
                  </ul>
                </div>
              </Accordion>

              <StepFooter
                onNext={() => handleAnalyzeFile()}
                nextLabel={isLoading ? 'Checking signal...' : 'Check signal'}
                nextDisabled={!selectedFile || isLoading}
                disabledReason={!selectedFile ? 'Add a valid WAV file to continue' : undefined}
                isLoading={isLoading}
              />
            </section>
          )}

          {/* STEP 2: CHECK SIGNAL */}
          {currentStep === 2 && decodeData && (
            <section className="upload-card" aria-labelledby="step2-title">
              <h3 id="step2-title" style={{ fontFamily: 'var(--font-heading)', fontSize: '20px', margin: 0 }}>
                Step 2: Check signal
              </h3>

              {/* Plain-Language Verdict Banner */}
              {decodeData.ecg_likeness.passed && analyzeData ? (
                <InlineAlert severity="success" title="This looks like an ECG">
                  Signal passed spectral energy, zero-crossing rate, and physiological peak spacing checks.
                  Resampled cleanly to {decodeData.target_sample_rate} Hz.
                </InlineAlert>
              ) : (
                <InlineAlert
                  severity="error"
                  title={`This does not look like an ECG: ${(
                    gateFailedDetails?.failed_checks || decodeData.ecg_likeness.failed_checks
                  ).join(', ')}`}
                >
                  <div>
                    <p style={{ margin: '0 0 8px 0' }}>
                      Adjust the channel, polarity, or sample rate controls below, or try one of the MIT-BIH demo recordings:
                    </p>
                    <div className="demo-chips-container">
                      {Array.isArray(demoList) &&
                        demoList.map((demo) => (
                          <button
                            type="button"
                            key={`step2-demo-${demo.id}`}
                            className="demo-chip"
                            onClick={async () => {
                              await handleSelectDemo(demo.id);
                            }}
                          >
                            ▶ {demo.label}
                          </button>
                        ))}
                    </div>
                  </div>
                </InlineAlert>
              )}

              {/* Polarity Auto-Suggestion */}
              {decodeData.suggested_invert_polarity && !invertPolarity && (
                <InlineAlert
                  severity="warning"
                  title="Upside-down R-peaks detected"
                  action={
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setInvertPolarity(true);
                        handleAnalyzeFile({ invert: true });
                      }}
                    >
                      Invert Polarity
                    </button>
                  }
                >
                  Negative deflections are stronger than positive peaks. Inverting polarity may improve detection.
                </InlineAlert>
              )}

              {/* Gate Metrics as Gauges */}
              <div className="gauges-grid">
                <Gauge
                  label="ECG Band Energy (0.5–40 Hz)"
                  value={decodeData.ecg_likeness.band_energy_ratio}
                  threshold={0.5}
                  thresholdType="min"
                  formatter={(v) => `${(v * 100).toFixed(1)}%`}
                  whyItMatters="Authentic ECG waves carry most of their energy between 0.5 and 40 Hz. Speech or music falls outside this band."
                />
                <Gauge
                  label="Zero-Crossing Rate (ZCR)"
                  value={decodeData.ecg_likeness.zero_crossing_rate}
                  threshold={0.15}
                  thresholdType="max"
                  formatter={(v) => v.toFixed(3)}
                  whyItMatters="High zero-crossing rates indicate high-frequency static or acoustic noise rather than clean heartbeats."
                />
                <Gauge
                  label="Flatline / Dropout Fraction"
                  value={decodeData.ecg_likeness.flatline_fraction ?? 0}
                  threshold={0.2}
                  thresholdType="max"
                  formatter={(v) => `${(v * 100).toFixed(1)}%`}
                  whyItMatters="Checks whether contacts dropped out or flatlined during the recording."
                />
              </div>

              {/* File Facts Table */}
              <div className="file-facts-card">
                <span className="section-micro-label">File Facts & Resampling</span>
                <table className="file-facts-table">
                  <tbody>
                    <tr>
                      <th>Effective Sample Rate</th>
                      <td className="tabular-nums">
                        {decodeData.original_sample_rate} Hz → {decodeData.target_sample_rate} Hz
                      </td>
                      <th>Channels</th>
                      <td>
                        {decodeData.channels === 1 ? '1 (Mono)' : `${decodeData.channels} (Channel ${selectedChannel + 1} active)`}
                      </td>
                    </tr>
                    <tr>
                      <th>Bit Depth</th>
                      <td className="tabular-nums">{decodeData.bit_depth ?? 16}-bit</td>
                      <th>Duration</th>
                      <td className="tabular-nums">{decodeData.original_duration_seconds} s ({decodeData.num_samples_original.toLocaleString()} samples)</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Signal Controls: Channel, Polarity, fs Override */}
              <div className="signal-controls-bar">
                {decodeData.channels > 1 && (
                  <div className="signal-control-item">
                    <label htmlFor="channel-select">Channel</label>
                    <select
                      id="channel-select"
                      value={selectedChannel}
                      onChange={(e) => {
                        const ch = Number(e.target.value);
                        setSelectedChannel(ch);
                        handleAnalyzeFile({ channel: ch });
                      }}
                    >
                      {Array.from({ length: decodeData.channels }).map((_, idx) => (
                        <option key={idx} value={idx}>
                          Channel {idx + 1}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <label className="signal-control-checkbox">
                  <input
                    type="checkbox"
                    checked={invertPolarity}
                    onChange={(e) => {
                      const inv = e.target.checked;
                      setInvertPolarity(inv);
                      handleAnalyzeFile({ invert: inv });
                    }}
                  />
                  <span>Invert polarity (−1×)</span>
                </label>

                <div className="signal-control-item">
                  <label htmlFor="fs-override-input">Sample Rate Override (Hz)</label>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <input
                      id="fs-override-input"
                      type="number"
                      min={100}
                      max={48000}
                      placeholder={String(decodeData.header_sample_rate || decodeData.original_sample_rate)}
                      value={fsOverride ?? ''}
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : null;
                        setFsOverride(val);
                      }}
                      style={{ width: '96px' }}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleAnalyzeFile({ fs: fsOverride })}
                      disabled={isLoading}
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </div>

              {fsOverride !== null && fsOverride !== decodeData.header_sample_rate && (
                <InlineAlert severity="warning" title="Sample Rate Override Active">
                  Timing, heart rate, and QRS widths are now calculated using {fsOverride} Hz instead of the file header rate ({decodeData.header_sample_rate} Hz).
                </InlineAlert>
              )}

              {/* Read-Only EcgViewer with Axes, Grid & Units */}
              {analyzeData && analyzeData.signal_samples.length > 0 && (
                <div>
                  <span className="section-micro-label">Decoded 360 Hz Signal Preview (Read-Only)</span>
                  <EcgViewer
                    signal={analyzeData.signal_samples}
                    sampleRate={360}
                    mode="readonly"
                    height={210}
                  />
                </div>
              )}

              <StepFooter
                onBack={() => setCurrentStep(1)}
                backLabel="Back: Add file"
                onNext={() => setCurrentStep(3)}
                nextLabel="Review R-peaks"
                nextDisabled={!decodeData.ecg_likeness.passed || !analyzeData}
                disabledReason={
                  !decodeData.ecg_likeness.passed
                    ? 'Signal must pass ECG check to continue'
                    : undefined
                }
              />
            </section>
          )}

      {/* STEP 3: REVIEW R-PEAKS */}
      {currentStep === 3 && analyzeData && (() => {
        const editsMade = countPeakEdits(originalPeaks, detectedPeaks);
        const rrList = detectedPeaks.slice(1).map((p, idx) => p - detectedPeaks[idx]);
        const sortedRR = [...rrList].sort((a, b) => a - b);
        const medianRR = sortedRR.length > 0 ? sortedRR[Math.floor(sortedRR.length / 2)] : 0;
        const meanHrVal =
          rrList.length > 0
            ? (60 * 360) / (rrList.reduce((acc, v) => acc + v, 0) / rrList.length)
            : null;

        const suspiciousChips: Array<{
          sample: number;
          type: 'extra' | 'missed';
          label: string;
          timeSec: number;
        }> = [];
        if (medianRR > 0) {
          rrList.forEach((rr, idx) => {
            if (rr < 0.5 * medianRR) {
              const targetSample = detectedPeaks[idx + 1];
              suspiciousChips.push({
                sample: targetSample,
                type: 'extra',
                label: `Possible extra peak at ${(targetSample / 360).toFixed(2)}s (short RR ${Math.round((rr / 360) * 1000)} ms)`,
                timeSec: targetSample / 360,
              });
            } else if (rr > 1.8 * medianRR) {
              const targetSample = detectedPeaks[idx];
              suspiciousChips.push({
                sample: targetSample,
                type: 'missed',
                label: `Possible missed peak after ${(targetSample / 360).toFixed(2)}s (long RR ${Math.round((rr / 360) * 1000)} ms)`,
                timeSec: targetSample / 360,
              });
            }
          });
        }

        return (
          <section className="upload-card" aria-labelledby="step3-title">
            <h3 id="step3-title" style={{ fontFamily: 'var(--font-heading)', fontSize: '20px', margin: 0 }}>
              Step 3: Review R-peaks
            </h3>
            <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)', margin: 0 }}>
              Inspect detected R-peaks. Use <strong>Add Peak (A)</strong> to click on any missed beat (snaps within ±40 ms),
              click a marker + <strong>Remove (Delete)</strong> to drop false detections, or use Undo/Redo.
            </p>

            {/* Stat Strip */}
            <div className="editor-toolbar">
              <span>
                <strong>Peaks:</strong> {detectedPeaks.length}
              </span>
              <span>
                <strong>Mean Heart Rate:</strong>{' '}
                {meanHrVal !== null ? `${fmt.metric(meanHrVal, 1)} BPM` : '--'}
              </span>
              <span>
                <strong>Edits Made:</strong> {editsMade}
              </span>
            </div>

            {/* Suspicious-Interval Chips */}
            {suspiciousChips.length > 0 && (
              <div>
                <span className="section-micro-label">Suspicious RR Intervals (Click to Jump)</span>
                <div className="demo-chips-container">
                  {suspiciousChips.map((chip, cIdx) => (
                    <button
                      key={`susp-${cIdx}`}
                      type="button"
                      className="demo-chip"
                      onClick={() => setSelectedPeakSample(chip.sample)}
                    >
                      ⚠ {chip.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Shared Interactive EcgViewer in Edit Mode */}
            <EcgViewer
              signal={analyzeData.signal_samples}
              sampleRate={360}
              mode="edit"
              peaks={detectedPeaks.map((s, idx) => ({
                sample: s,
                label: String(idx + 1),
              }))}
              selectedPeakSample={selectedPeakSample}
              onSelectPeak={setSelectedPeakSample}
              onAddPeak={handleAddPeak}
              onRemovePeak={handleRemovePeak}
              onUndo={handleUndoPeak}
              onRedo={handleRedoPeak}
              onResetPeaks={handleResetPeaks}
              canUndo={pastPeaks.length > 0}
              canRedo={futurePeaks.length > 0}
              height={260}
            />

            {/* Stage Log Progress Panel */}
            {stageLog.length > 0 && (
              <Accordion title={`Analysis Stage Log (${stageLog.length} steps)`}>
                <ol style={{ margin: 0, paddingLeft: '20px', fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                  {stageLog.map((entry, idx) => (
                    <li key={`stage-${idx}`}>{entry}</li>
                  ))}
                </ol>
              </Accordion>
            )}

            <StepFooter
              onBack={() => setCurrentStep(2)}
              backLabel="Back: Check signal"
              onNext={() => {
                if (resultsStale || editsMade > 0) {
                  handleReanalyzeWithPeaks(4);
                } else {
                  setCurrentStep(4);
                }
              }}
              nextLabel={
                isLoading
                  ? 'Analysing beats...'
                  : resultsStale || editsMade > 0
                  ? 'Analyse beats (re-run)'
                  : 'Analyse beats'
              }
              nextDisabled={detectedPeaks.length < 2 || isLoading}
              disabledReason={
                detectedPeaks.length < 2 ? 'At least 2 peaks are required' : undefined
              }
              isLoading={isLoading}
            />
          </section>
        );
      })()}

      {/* STEP 4: RESULTS */}
      {currentStep === 4 && analyzeData && (() => {
        const sum = analyzeData.rhythm_summary;
        const recLevel = sum.recording_level || sum.max_risk_level;
        const recScore = sum.recording_level_score ?? sum.max_risk_score;
        const highestLvl = sum.highest_beat_level || sum.max_risk_level;
        const highestScore = sum.highest_beat_score || sum.max_risk_score;
        const totalAnalysed = sum.analysed_beats || sum.total_beats;
        const totalDetected = sum.total_detected_peaks || totalAnalysed;
        const edgeSkipped = sum.edge_skipped_count || 0;
        const flaggedCount = recommendation?.numbers?.k ?? sum.class_counts.S + sum.class_counts.V + sum.class_counts.F + sum.class_counts.Q;
        const activeBeat = analyzeData.beats[selectedBeatIdx] || analyzeData.beats[0];

        // RR Tachogram data
        const rrPoints = analyzeData.beats.map((b) => ({
          idx: b.beat_index,
          t: b.time_seconds,
          rrMs: Math.round((b.rr_prev / 360) * 1000),
          flagged: b.predicted_class !== 'N' && (b.risk_level === 'MODERATE' || b.risk_level === 'HIGH'),
        }));
        const rrSorted = [...rrPoints].map((p) => p.rrMs).sort((a, b) => a - b);
        const medianRRms = rrSorted.length > 0 ? rrSorted[Math.floor(rrSorted.length / 2)] : 800;

        // Filtered beats for Table View
        const filteredBeats = analyzeData.beats.filter((b) => {
          if (filterClass !== 'ALL' && b.predicted_class !== filterClass) return false;
          if (filterLevel !== 'ALL' && b.risk_level !== filterLevel) return false;
          if (filterFlaggedOnly && (b.predicted_class === 'N' || b.risk_level === 'LOW')) return false;
          return true;
        });

        const handleExportCsv = () => {
          const headers = ['beat_index', 'time_s', 'r_peak_sample', 'predicted_class', 'risk_score', 'risk_level', 'certainty', 'rr_prev_ms', 'qrs_ms'];
          const rows = filteredBeats.map((b) => [
            b.beat_index + 1,
            b.time_seconds.toFixed(3),
            b.r_peak_sample,
            b.predicted_class,
            b.risk_score.toFixed(1),
            b.risk_level,
            (b.certainty ?? 0).toFixed(2),
            Math.round((b.rr_prev / 360) * 1000),
            b.qrs_duration_ms !== null && b.qrs_duration_ms !== undefined ? b.qrs_duration_ms.toFixed(1) : '',
          ]);
          const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
          const blob = new Blob([csv], { type: 'text/csv' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${analyzeData.filename}_beats.csv`;
          a.click();
          URL.revokeObjectURL(url);
        };

        return (
          <section className="upload-card" aria-labelledby="step4-title">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
              <h3 id="step4-title" style={{ fontFamily: 'var(--font-heading)', fontSize: '20px', margin: 0 }}>
                Step 4: Results
              </h3>
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', fontWeight: 600 }}>
                Based on {detectedPeaks.length} peaks ({countPeakEdits(originalPeaks, detectedPeaks)} edited)
              </span>
            </div>

            {/* a) Verdict Card */}
            <div className="verdict-dashboard-card">
              <div className="verdict-card-top">
                <LevelBadge level={recLevel} label={`Recording level: ${recLevel} (${fmt.score(recScore)})`} size="lg" />
                <span className="verdict-highest-beat tabular-nums">
                  Highest single beat: <strong>{highestLvl}</strong> ({fmt.score(highestScore)})
                </span>
              </div>
              <p className="verdict-card-summary">
                Analysed <strong>{totalAnalysed}</strong> of <strong>{totalDetected}</strong> detected beats
                {edgeSkipped > 0 ? `; ${edgeSkipped} edge beats skipped (not enough signal before or after)` : ''}.
                {' '}The level describes the recording overall. Flags describe individual beats.
              </p>
              <div className="verdict-meta-row tabular-nums">
                <span>Recording quality: <strong>{fmt.score(sum.recording_quality ?? 0.95, 2)}</strong></span>
                {activeBeat && (
                  <span>Selected beat certainty: <strong>{fmt.certainty(activeBeat.certainty, activeBeat.certainty_label)}</strong></span>
                )}
              </div>
            </div>

            {/* b) Metric Tiles + Predicted-Class Mix */}
            <div className="step4-metrics-row">
              <MetricTile
                title="Heart Rate"
                value={fmt.bpm(sum.mean_hr_bpm)}
                subtext={`Range: ${fmt.bpm(sum.min_hr_bpm)} – ${fmt.bpm(sum.max_hr_bpm)}`}
              />
              <MetricTile
                title="Flagged Beats"
                value={`${flaggedCount} of ${totalAnalysed}`}
                subtext={
                  sum.burden_intervals?.S && flaggedCount === (sum.class_counts.S || 0)
                    ? fmt.wilson(flaggedCount, totalAnalysed, sum.burden_intervals.S[0], sum.burden_intervals.S[1])
                    : `${fmt.percent((flaggedCount / Math.max(1, totalAnalysed)) * 100, 'share', true)}`
                }
                status={flaggedCount > 0 ? 'warning' : 'normal'}
              />
              <MetricTile
                title="Ectopic Burdens (95% CI)"
                value={`V: ${sum.class_counts.V || 0} | S: ${sum.class_counts.S || 0}`}
                subtext={
                  sum.burden_intervals?.V
                    ? `V: ${fmt.wilson(sum.class_counts.V || 0, totalAnalysed, sum.burden_intervals.V[0], sum.burden_intervals.V[1])}`
                    : undefined
                }
              />
            </div>

            {/* Stacked Class Mix Bar */}
            <div className="class-mix-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span className="section-micro-label" style={{ margin: 0 }}>Predicted-Class Mix</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {(['N', 'S', 'V', 'F', 'Q'] as const).map((cls) => (
                    <span key={cls} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}>
                      <ClassChip beatClass={cls} size="sm" />
                      <strong className="tabular-nums">{sum.class_counts[cls] || 0}</strong>
                    </span>
                  ))}
                </div>
              </div>
              <div className="class-mix-bar" role="img" aria-label="Stacked bar of predicted beat classes">
                {(['N', 'S', 'V', 'F', 'Q'] as const).map((cls) => {
                  const cnt = sum.class_counts[cls] || 0;
                  if (cnt === 0) return null;
                  const pct = (cnt / Math.max(1, totalAnalysed)) * 100;
                  return (
                    <div
                      key={`bar-${cls}`}
                      className={`class-mix-seg seg-${cls.toLowerCase()}`}
                      style={{ width: `${pct}%` }}
                      title={`${cls}: ${cnt} beats (${pct.toFixed(1)}%)`}
                    />
                  );
                })}
              </div>
            </div>

            {/* c) Annotated Read-Only EcgViewer */}
            <div>
              <span className="section-micro-label">Annotated Waveform (Click Any Peak to Open Details)</span>
              <EcgViewer
                signal={analyzeData.signal_samples}
                sampleRate={360}
                mode="readonly"
                peaks={analyzeData.beats.map((b) => ({
                  sample: b.r_peak_sample,
                  beatClass: b.predicted_class,
                  isFlagged: b.predicted_class !== 'N' && b.risk_level !== 'LOW',
                }))}
                selectedPeakSample={activeBeat?.r_peak_sample ?? null}
                onSelectPeak={(sample) => {
                  const foundIdx = analyzeData.beats.findIndex((b) => b.r_peak_sample === sample);
                  if (foundIdx >= 0) {
                    setSelectedBeatIdx(foundIdx);
                    setIsBeatDrawerOpen(true);
                  }
                }}
                height={220}
              />
            </div>

            {/* d) RR Tachogram with +/-20% Median Band */}
            {rrPoints.length > 1 && (
              <div className="tachogram-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <span className="section-micro-label" style={{ margin: 0 }}>RR Tachogram (ms vs time, ±20% median band)</span>
                  <span className="tabular-nums" style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                    Median RR: {medianRRms} ms ({Math.round(60000 / Math.max(1, medianRRms))} BPM)
                  </span>
                </div>
                <svg viewBox="0 0 600 110" className="tachogram-svg" role="img" aria-label="RR Tachogram chart">
                  {(() => {
                    const minRR = Math.min(300, ...rrPoints.map((p) => p.rrMs)) - 50;
                    const maxRR = Math.max(1300, ...rrPoints.map((p) => p.rrMs)) + 50;
                    const maxT = Math.max(1, analyzeData.duration_seconds);
                    const yFor = (rr: number) => 95 - ((rr - minRR) / (maxRR - minRR || 1)) * 80;
                    const xFor = (t: number) => 36 + (t / maxT) * 548;
                    const yLo = yFor(medianRRms * 1.2);
                    const yHi = yFor(medianRRms * 0.8);

                    return (
                      <>
                        {/* +/- 20% normal band */}
                        <rect x="36" y={Math.min(yLo, yHi)} width="548" height={Math.abs(yHi - yLo)} fill="rgba(31, 95, 91, 0.1)" />
                        <line x1="36" y1={yFor(medianRRms)} x2="584" y2={yFor(medianRRms)} stroke="#1F5F5B" strokeDasharray="3 3" strokeWidth="1" />
                        <text x="4" y={yFor(medianRRms) + 3} fontSize="9" fill="#5C5346">{medianRRms}</text>
                        <polyline
                          fill="none"
                          stroke="#6B5B48"
                          strokeWidth="1.5"
                          points={rrPoints.map((p) => `${xFor(p.t).toFixed(1)},${yFor(p.rrMs).toFixed(1)}`).join(' ')}
                        />
                        {rrPoints.map((p) => (
                          <circle
                            key={`rr-${p.idx}`}
                            cx={xFor(p.t)}
                            cy={yFor(p.rrMs)}
                            r={p.flagged ? 4.5 : 3}
                            fill={p.flagged ? '#C98A1B' : '#1F5F5B'}
                            stroke="#FFFBF0"
                            strokeWidth="1"
                          />
                        ))}
                      </>
                    );
                  })()}
                </svg>
              </div>
            )}

            {/* e) & g) Beat Strip / Table View Toggle + CSV Export */}
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <span className="section-micro-label" style={{ margin: 0 }}>
                  Analysed Beats ({analyzeData.beats.length}) — Click to Inspect
                </span>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <button
                    type="button"
                    className={`ecg-tool-btn ${step4ViewMode === 'strip' ? 'is-active' : ''}`}
                    onClick={() => setStep4ViewMode('strip')}
                  >
                    <LayoutGrid size={14} aria-hidden="true" /> Strip
                  </button>
                  <button
                    type="button"
                    className={`ecg-tool-btn ${step4ViewMode === 'table' ? 'is-active' : ''}`}
                    onClick={() => setStep4ViewMode('table')}
                  >
                    <Table size={14} aria-hidden="true" /> Table
                  </button>
                  {step4ViewMode === 'table' && (
                    <button type="button" className="ecg-tool-btn" onClick={handleExportCsv}>
                      <Download size={14} aria-hidden="true" /> Export CSV
                    </button>
                  )}
                </div>
              </div>

              {step4ViewMode === 'strip' ? (
                <div className="beat-strip-wrapper">
                  <button
                    type="button"
                    className="beat-strip-arrow"
                    aria-label="Scroll beat strip left"
                    onClick={() => beatStripRef.current?.scrollBy({ left: -260, behavior: 'smooth' })}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <div ref={beatStripRef} className="beat-strip-scroll">
                    {analyzeData.beats.map((beat) => (
                      <BeatCard
                        key={`strip-beat-${beat.beat_index}`}
                        beatIndex={beat.beat_index}
                        timeSeconds={beat.time_seconds}
                        predictedClass={beat.predicted_class}
                        riskLevel={beat.risk_level}
                        waveform={beat.waveform || []}
                        isSelected={selectedBeatIdx === beat.beat_index}
                        isFlagged={beat.predicted_class !== 'N' && beat.risk_level !== 'LOW'}
                        onClick={() => {
                          setSelectedBeatIdx(beat.beat_index);
                          setIsBeatDrawerOpen(true);
                        }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    className="beat-strip-arrow"
                    aria-label="Scroll beat strip right"
                    onClick={() => beatStripRef.current?.scrollBy({ left: 260, behavior: 'smooth' })}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              ) : (
                <div className="beat-table-panel">
                  <div className="beat-table-filters">
                    <label>
                      Class:{' '}
                      <select value={filterClass} onChange={(e) => setFilterClass(e.target.value)}>
                        <option value="ALL">All</option>
                        <option value="N">N</option>
                        <option value="S">S</option>
                        <option value="V">V</option>
                        <option value="F">F</option>
                        <option value="Q">Q</option>
                      </select>
                    </label>
                    <label>
                      Level:{' '}
                      <select value={filterLevel} onChange={(e) => setFilterLevel(e.target.value)}>
                        <option value="ALL">All</option>
                        <option value="LOW">LOW</option>
                        <option value="MODERATE">MODERATE</option>
                        <option value="HIGH">HIGH</option>
                      </select>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <input
                        type="checkbox"
                        checked={filterFlaggedOnly}
                        onChange={(e) => setFilterFlaggedOnly(e.target.checked)}
                      />
                      Flagged only
                    </label>
                  </div>

                  <div style={{ overflowX: 'auto' }}>
                    <table className="ecg-peaks-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Time (s)</th>
                          <th>Class</th>
                          <th>Level</th>
                          <th>Score</th>
                          <th>Certainty</th>
                          <th>RR prev (ms)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredBeats.map((b) => (
                          <tr
                            key={`tbl-beat-${b.beat_index}`}
                            className={selectedBeatIdx === b.beat_index ? 'is-selected' : ''}
                            onClick={() => {
                              setSelectedBeatIdx(b.beat_index);
                              setIsBeatDrawerOpen(true);
                            }}
                          >
                            <td className="tabular-nums">{b.beat_index + 1}</td>
                            <td className="tabular-nums">{fmt.metric(b.time_seconds, 2)}</td>
                            <td><ClassChip beatClass={b.predicted_class} size="sm" /></td>
                            <td><LevelBadge level={b.risk_level} size="sm" /></td>
                            <td className="tabular-nums">{fmt.score(b.risk_score)}</td>
                            <td className="tabular-nums">{fmt.certainty(b.certainty, b.certainty_label)}</td>
                            <td className="tabular-nums">{Math.round((b.rr_prev / 360) * 1000)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* h) Model Blind-Spot Panel */}
            {activeBeat?.model_reliability && (
              <Accordion title={`Model Blind Spots (${analyzeData.model_name} on held-out DS2 test)`}>
                <p style={{ margin: '0 0 6px 0', fontSize: 'var(--font-size-xs)' }}>
                  Known recall on DS2 test recordings: Fusion (F): <strong>{fmt.percent(activeBeat.model_reliability.ds2_f_recall ?? 0, 'accuracy')}</strong>,
                  Unclassifiable (Q): <strong>{fmt.percent(activeBeat.model_reliability.ds2_q_recall ?? 0, 'accuracy')}</strong>.
                  Rare classes with near-zero recall may be missed or labelled as another class.
                </p>
              </Accordion>
            )}

            {/* f) Beat Detail Drawer (W-07) */}
            {activeBeat && (
              <Drawer
                isOpen={isBeatDrawerOpen}
                onClose={() => setIsBeatDrawerOpen(false)}
                title={`Beat #${activeBeat.beat_index + 1} Details (${fmt.metric(activeBeat.time_seconds, 2)}s)`}
                footer={
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={selectedBeatIdx <= 0}
                        onClick={() => setSelectedBeatIdx((i) => Math.max(0, i - 1))}
                      >
                        <ChevronLeft size={14} /> Previous
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={selectedBeatIdx >= analyzeData.beats.length - 1}
                        onClick={() => setSelectedBeatIdx((i) => Math.min(analyzeData.beats.length - 1, i + 1))}
                      >
                        Next <ChevronRight size={14} />
                      </button>
                    </div>
                    {onOpenBeatInCheckHeartbeat && (
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => onOpenBeatInCheckHeartbeat(activeBeat, model, timelineMode)}
                      >
                        Open this beat in Check a Heartbeat
                      </button>
                    )}
                  </div>
                }
              >
                {(() => {
                  const beat = activeBeat;
                  const win = beat.waveform || [];
                  const minV = win.length > 0 ? Math.min(...win) : -2;
                  const maxV = win.length > 0 ? Math.max(...win) : 2;
                  const rangeV = Math.max(1e-4, maxV - minV);
                  const svgPoints = win.map((v, idx) => `${(idx / Math.max(1, win.length - 1)) * 380},${80 - ((v - minV) / rangeV) * 68 - 6}`).join(' ');
                  const rOffset = beat.r_peak_offset ?? (timelineMode === 'phase2_offline' ? 90 : 199);
                  const rX = (rOffset / Math.max(1, win.length - 1)) * 380;
                  const qrsOnsetX = beat.qrs_onset_sample != null ? (beat.qrs_onset_sample / Math.max(1, win.length - 1)) * 380 : null;
                  const qrsOffsetX = beat.qrs_offset_sample != null ? (beat.qrs_offset_sample / Math.max(1, win.length - 1)) * 380 : null;

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px' }}>
                      {/* 200-sample waveform */}
                      {win.length > 0 && (
                        <div style={{ backgroundColor: 'var(--color-bg)', padding: '8px', borderRadius: '6px', border: '1px solid var(--color-border)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--color-text-muted)', marginBottom: '4px' }}>
                            <span>Window: {win.length} samples (R at {rOffset})</span>
                            <span>QRS band shaded</span>
                          </div>
                          <svg viewBox="0 0 380 80" style={{ width: '100%', height: '80px', display: 'block' }}>
                            {qrsOnsetX !== null && qrsOffsetX !== null && qrsOffsetX > qrsOnsetX && (
                              <rect x={qrsOnsetX} y="0" width={qrsOffsetX - qrsOnsetX} height="80" fill="rgba(31, 95, 91, 0.15)" />
                            )}
                            <line x1={rX} y1="0" x2={rX} y2="80" stroke="#B5532F" strokeDasharray="3 3" strokeWidth="1.5" />
                            <polyline points={svgPoints} fill="none" stroke="#2B2118" strokeWidth="1.5" />
                          </svg>
                        </div>
                      )}

                      {/* Class & Probabilities */}
                      <div>
                        <strong style={{ display: 'block', marginBottom: '6px' }}>Calibrated Class Probabilities</strong>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {(['N', 'S', 'V', 'F', 'Q'] as const).map((cls) => {
                            const p = beat.probabilities?.[cls] || 0;
                            return (
                              <div key={cls} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                                <ClassChip beatClass={cls} size="sm" />
                                <div style={{ flex: 1, height: '6px', backgroundColor: 'var(--color-surface-alt)', borderRadius: '3px', overflow: 'hidden' }}>
                                  <div style={{ width: `${Math.min(100, p * 100)}%`, height: '100%', backgroundColor: `var(--color-class-${cls.toLowerCase()})` }} />
                                </div>
                                <span className="tabular-nums" style={{ width: '48px', textAlign: 'right' }}>{fmt.percent(p, 'accuracy')}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Certainty & Quality */}
                      <div className="drawer-kv-grid">
                        <div><strong>Certainty:</strong> {fmt.certainty(beat.certainty, beat.certainty_label)}</div>
                        <div><strong>Model prob ({beat.predicted_class}):</strong> {fmt.percent(beat.predicted_class_probability ?? beat.confidence, 'accuracy')}</div>
                        <div><strong>Quality (Q):</strong> {fmt.score(beat.signal_quality_details?.quality_score, 2)}</div>
                        <div><strong>Risk Score:</strong> {fmt.score(beat.risk_score)} ({beat.risk_level})</div>
                      </div>

                      {/* A / I / M Components */}
                      <div>
                        <strong style={{ display: 'block', marginBottom: '4px' }}>Risk Components (A / I / M)</strong>
                        <div className="drawer-kv-grid">
                          <div>Model Severity (A, 60%): {fmt.score(beat.risk_components?.model_severity_A, 2)}</div>
                          <div>Irregularity (I, 25%): {fmt.score(beat.risk_components?.rhythm_irregularity_I, 2)}</div>
                          <div>Morphology (M, 15%): {fmt.score(beat.risk_components?.morphology_deviation_M, 2)}</div>
                        </div>
                      </div>

                      {/* Estimated QRS Width vs Training Normal Reference */}
                      <div>
                        <strong style={{ display: 'block', marginBottom: '4px' }}>Estimated QRS width (algorithm estimate)</strong>
                        <div>{fmt.ms(beat.qrs_duration_ms)} | FWHM: {beat.fwhm_ms != null ? fmt.ms(beat.fwhm_ms) : (timelineMode === 'phase4_causal' ? 'N/A (Causal Mode)' : 'N/A')}</div>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                          Training normal median {fmt.ms(beat.qrs_reference_median || 30.56)}, IQR {fmt.ms(beat.qrs_reference_iqr || 50.0)}, robust z = {beat.qrs_robust_z ?? 'N/A'}
                        </div>
                        <div style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>
                          Compared with normal beats in the training data, not a clinical measurement.
                        </div>
                      </div>

                      {/* Rhythm Metrics & DS2 Reliability */}
                      <div>
                        <strong style={{ display: 'block', marginBottom: '4px' }}>Rhythm & Held-Out Reliability</strong>
                        <div className="drawer-kv-grid">
                          <div>PI: {fmt.score(beat.rhythm_metrics?.prematurity_index, 2)}</div>
                          <div>PR: {timelineMode === 'phase4_causal' ? 'N/A (Requires future signal)' : fmt.score(beat.rhythm_metrics?.pause_ratio_PR, 2)}</div>
                          <div>SR: {timelineMode === 'phase4_causal' ? 'N/A (Requires future signal)' : fmt.score(beat.rhythm_metrics?.pair_sum_ratio_SR, 2)}</div>
                          <div>DS2 Precision ({beat.predicted_class}): {fmt.percent(beat.model_reliability?.ds2_precision || 0, 'accuracy')}</div>
                          <div>DS2 Recall ({beat.predicted_class}): {fmt.percent(beat.model_reliability?.ds2_recall || 0, 'accuracy')}</div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </Drawer>
            )}

            <StepFooter
              onBack={() => setCurrentStep(3)}
              backLabel="Back: Review R-peaks"
              onNext={() => setCurrentStep(5)}
              nextLabel="Next steps"
            />
          </section>
        );
      })()}

      {/* STEP 5: RECOMMENDATIONS & REPORT EXPORT */}
      {currentStep === 5 && analyzeData && (
        <section className="upload-card" aria-labelledby="step5-title">
          <h3 id="step5-title" style={{ fontFamily: 'var(--font-serif)', fontSize: '18px' }}>
            Step 5: Review Screening Guidance, Symptom Escalation & Report Export
          </h3>

          {/* Error Message if re-evaluation failed */}
          {recError && (
            <div
              style={{
                backgroundColor: '#fee2e2',
                border: '1px solid #ef4444',
                color: '#991b1b',
                padding: '12px 16px',
                borderRadius: '6px',
                fontSize: '13px',
                marginBottom: '16px',
              }}
            >
              <strong>Guidance Update Error:</strong> {recError}
            </div>
          )}

          {recommendation && (
            <>
              {/* Urgent Sticky / Top Banner */}
              {recommendation.urgent && (
                <div
                  className="urgent-sticky-banner"
                  style={{
                    backgroundColor: '#fee2e2',
                    border: '2px solid #ef4444',
                    borderRadius: '8px',
                    padding: '16px',
                    marginBottom: '16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                  }}
                >
                  <AlertTriangle size={32} color="#b91c1c" />
                  <div>
                    <h4 style={{ margin: 0, color: '#991b1b', fontSize: '16px', fontWeight: 700 }}>
                      Urgent Medical Attention Advised
                    </h4>
                    <p style={{ margin: '4px 0 0 0', color: '#7f1d1d', fontSize: '13px' }}>
                      Emergency symptoms were reported or high-risk features detected. Seek medical help now or call local emergency services (112 in India).
                    </p>
                  </div>
                </div>
              )}

              {/* 5-Segment Suggested-Next-Step Indicator */}
              <div className="ladder-container">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>Suggested Next Step</h4>
                  <span
                    className={`ladder-badge step-${recommendation.next_step.index}`}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '12px',
                      fontSize: '12px',
                      fontWeight: 600,
                      backgroundColor: recommendation.urgent ? 'var(--color-error-bg)' : 'var(--accent-weak)',
                      color: recommendation.urgent ? 'var(--color-error-text)' : 'var(--color-primary)',
                    }}
                  >
                    Step {recommendation.next_step.index}: {recommendation.next_step.label}
                  </span>
                </div>
                <div className="ladder-segments" role="list" aria-label="Next step scale">
                  {[
                    { idx: 0, label: 'Record again' },
                    { idx: 1, label: 'Keep your report' },
                    { idx: 2, label: 'Share it with a doctor' },
                    { idx: 3, label: 'Contact a doctor soon' },
                    { idx: 4, label: 'Get urgent medical care' },
                  ].map((seg) => {
                    const isActive = seg.idx === recommendation.next_step.index;
                    const isPassed = seg.idx < recommendation.next_step.index;
                    return (
                      <div
                        key={`seg-${seg.idx}`}
                        role="listitem"
                        className={`ladder-segment ${isActive ? 'is-active' : ''} ${isPassed ? 'is-passed' : ''} ${seg.idx === 4 && isActive ? 'is-urgent' : ''}`}
                      >
                        <div className="ladder-segment-bar" />
                        <span className="ladder-segment-label">{seg.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Recommendation Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
                {recommendation.cards.map((card) => (
                  <div
                    key={card.id}
                    className={`recommendation-card card-${card.kind} severity-${card.severity}`}
                    style={{
                      border: `1px solid ${card.severity === 'critical' ? '#fca5a5' : card.severity === 'urgent' ? '#fdba74' : 'var(--color-border)'}`,
                      borderLeft: `5px solid ${card.severity === 'critical' ? '#dc2626' : card.severity === 'urgent' ? '#ea580c' : card.severity === 'warning' ? '#f59e0b' : 'var(--color-primary)'}`,
                      borderRadius: '6px',
                      padding: '14px 16px',
                      backgroundColor: card.severity === 'critical' ? '#fff5f5' : 'var(--color-surface)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      {card.severity === 'critical' ? (
                        <ShieldAlert size={20} color="#dc2626" />
                      ) : card.severity === 'urgent' ? (
                        <AlertTriangle size={20} color="#ea580c" />
                      ) : (
                        <Info size={20} color="var(--color-primary)" />
                      )}
                      <strong style={{ fontSize: '14px' }}>{card.title}</strong>
                    </div>
                    <p style={{ fontSize: '13px', lineHeight: 1.5, margin: '0 0 8px 0' }}>{card.body}</p>
                    {card.bullets && card.bullets.length > 0 && (
                      <ul style={{ paddingLeft: '20px', margin: 0, fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {card.bullets.map((b, bIdx) => (
                          <li key={`${card.id}-b-${bIdx}`}>{b}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>

              {/* Interactive Symptom Checklist Fieldset */}
              <fieldset className="symptom-checklist-fieldset no-print">
                <legend className="symptom-checklist-legend">
                  Add symptoms (optional)
                  {isUpdatingRec && (
                    <span style={{ fontSize: '11px', color: 'var(--color-primary)', fontWeight: 'normal', marginLeft: '8px' }}>
                      (Re-evaluating guidance...)
                    </span>
                  )}
                </legend>
                <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: '0 0 12px 0' }}>
                  Symptoms change the advice only, never the score.
                </p>

                <div style={{ marginBottom: '12px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-error-text)', display: 'block', marginBottom: '4px' }}>
                    Needs urgent care
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    {[
                      { id: 'chest_pain', label: 'Chest pain, pressure or tightness' },
                      { id: 'fainting', label: 'Fainting or nearly fainting' },
                      { id: 'severe_breathless', label: 'Severe shortness of breath' },
                      { id: 'sudden_weakness', label: 'Sudden weakness, confusion or trouble speaking' },
                    ].map((sym) => (
                      <label key={sym.id} className="symptom-tap-row">
                        <input
                          type="checkbox"
                          checked={urgentSymptoms.includes(sym.id)}
                          onChange={() => handleToggleUrgentSymptom(sym.id)}
                        />
                        <span>{sym.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-text)', display: 'block', marginBottom: '4px' }}>
                    Mention to a doctor
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    {[
                      { id: 'palpitations', label: 'Pounding, racing or skipping heartbeat' },
                      { id: 'dizziness', label: 'Dizziness or light-headedness' },
                      { id: 'tiredness', label: 'Unusual tiredness' },
                    ].map((sym) => (
                      <label key={sym.id} className="symptom-tap-row">
                        <input
                          type="checkbox"
                          checked={nonurgentSymptoms.includes(sym.id)}
                          onChange={() => handleToggleNonurgentSymptom(sym.id)}
                        />
                        <span>{sym.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </fieldset>

              {/* What this analysis cannot tell you */}
              {recommendation.cannot_tell && recommendation.cannot_tell.length > 0 && (
                <details
                  open={recommendation.tier_id === 'T0' || recommendation.tier_id === 'T1'}
                  style={{
                    backgroundColor: 'var(--color-bg)',
                    padding: '12px 16px',
                    borderRadius: '6px',
                    border: '1px solid var(--color-border)',
                    fontSize: '12px',
                    marginBottom: '12px',
                  }}
                >
                  <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                    What this analysis cannot tell you
                  </summary>
                  <ul style={{ paddingLeft: '18px', marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {recommendation.cannot_tell.map((item, idx) => (
                      <li key={`ct-${idx}`}>{item}</li>
                    ))}
                  </ul>
                </details>
              )}

              {/* How we decided (Rule Trace) */}
              {recommendation.rule_trace && recommendation.rule_trace.length > 0 && (
                <Accordion title={`How we decided (${recommendation.rule_trace.length} rules evaluated)`}>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left' }}>
                          <th style={{ padding: '4px 8px' }}>Rule ID</th>
                          <th style={{ padding: '4px 8px' }}>Logic Expression</th>
                          <th style={{ padding: '4px 8px' }}>Concrete Values</th>
                          <th style={{ padding: '4px 8px' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recommendation.rule_trace.map((r, rIdx) => (
                          <tr key={`rt-${rIdx}`} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                            <td style={{ padding: '4px 8px', fontFamily: 'monospace' }}>{r.rule_id}</td>
                            <td style={{ padding: '4px 8px', fontFamily: 'monospace' }}>{r.expression}</td>
                            <td style={{ padding: '4px 8px', fontFamily: 'monospace' }}>{JSON.stringify(r.values)}</td>
                            <td style={{ padding: '4px 8px', fontWeight: 600, color: r.passed ? 'var(--color-success-text)' : 'var(--color-text-muted)' }}>
                              {r.passed ? 'Triggered / Passed' : 'Did Not Trigger'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Accordion>
              )}

              {/* Academic Prototype Disclaimer */}
              <div
                className="print-disclaimer-box"
                style={{
                  padding: '12px 16px',
                  backgroundColor: '#fffdfa',
                  border: '1px solid var(--color-border)',
                  borderRadius: '6px',
                  fontSize: '11px',
                  color: 'var(--color-text-muted)',
                  marginTop: '12px',
                }}
              >
                <strong>Mandatory Academic Disclaimer:</strong> {recommendation.disclaimer}
              </div>
            </>
          )}

          {/* Export & Navigation Actions */}
          <div className="step-actions no-print" style={{ flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => window.print()}
                title="Print summary report or save as PDF"
              >
                <Printer size={16} /> Print / Save PDF
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  const exportObj = includeSignalInJson
                    ? analyzeData
                    : { ...analyzeData, signal_samples: undefined };
                  const blob = new Blob([JSON.stringify(exportObj, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${analyzeData.filename}_analysis.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                <Download size={16} /> Download JSON
              </button>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--color-text-muted)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={includeSignalInJson}
                  onChange={(e) => setIncludeSignalInJson(e.target.checked)}
                />
                Include signal
              </label>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  const summaryText = recommendation
                    ? `ECG Screening Summary (${analyzeData.filename})\nTier: ${recommendation.tier_id} - ${recommendation.tier_title}\nNext Step: Step ${recommendation.next_step.index}: ${recommendation.next_step.label}\n${recommendation.cards.map((c) => `- ${c.title}: ${c.body}`).join('\n')}`
                    : '';
                  if (navigator.clipboard && summaryText) {
                    navigator.clipboard.writeText(summaryText).catch(() => {});
                  }
                  setCopiedSummary(true);
                  setTimeout(() => setCopiedSummary(false), 2000);
                }}
              >
                {copiedSummary ? <Check size={16} /> : <Copy size={16} />}
                {copiedSummary ? 'Copied' : 'Copy summary text'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="btn-secondary" onClick={() => setCurrentStep(4)}>
                <ChevronLeft size={16} /> Back: Results
              </button>
              <button type="button" className="btn-primary" onClick={handleResetFlow}>
                <RotateCcw size={16} /> Start over
              </button>
            </div>
          </div>
        </section>
      )}
        </div>

        {/* Sticky 320px Session Summary Rail */}
        <aside className="session-summary-rail" aria-label="Session summary">
          <details className="session-rail-details" open>
            <summary className="session-rail-header">
              <span>Session Summary</span>
              <span className="session-rail-status">
                {analyzeData ? 'Analysed' : decodeData ? 'Decoded' : selectedFile ? 'File ready' : 'Idle'}
              </span>
            </summary>

            <div className="session-rail-body">
              <div className="session-rail-row">
                <span className="rail-label">File</span>
                <span className="rail-val">{selectedFile ? selectedFile.name : 'None'}</span>
              </div>
              <div className="session-rail-row">
                <span className="rail-label">Duration / Rate</span>
                <span className="rail-val tabular-nums">
                  {wavHeader?.durationSec !== undefined
                    ? `${wavHeader.durationSec.toFixed(1)} s @ ${fsOverride || wavHeader.sampleRate} Hz`
                    : decodeData
                    ? `${decodeData.original_duration_seconds} s @ ${decodeData.original_sample_rate} Hz`
                    : '—'}
                </span>
              </div>
              <div className="session-rail-row">
                <span className="rail-label">Channel / Polarity</span>
                <span className="rail-val">
                  Ch {selectedChannel + 1} {invertPolarity ? '(Inverted)' : '(Normal)'}
                </span>
              </div>
              <div className="session-rail-row">
                <span className="rail-label">Model</span>
                <span className="rail-val">{model}</span>
              </div>
              <div className="session-rail-row">
                <span className="rail-label">Experiment</span>
                <span className="rail-val">
                  {timelineMode === 'phase2_offline' ? 'Offline (R-90..R+109)' : 'Causal (R-199..R)'}
                </span>
              </div>
              <div className="session-rail-row">
                <span className="rail-label">Peaks</span>
                <span className="rail-val tabular-nums">
                  {analyzeData
                    ? `${detectedPeaks.length} (${Math.abs(detectedPeaks.length - originalPeaks.length)} edited)`
                    : '—'}
                </span>
              </div>
            </div>
          </details>
        </aside>
      </div>
    </div>
  );
};
