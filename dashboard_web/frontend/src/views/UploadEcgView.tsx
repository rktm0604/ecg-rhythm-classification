import React, { useState, useEffect, useRef } from 'react';
import {
  UploadCloud,
  AlertTriangle,
  Play,
  RotateCcw,
  Printer,
  Download,
  ChevronRight,
  ChevronLeft,
  FileAudio,
  ShieldAlert,
} from 'lucide-react';
import {
  EcgAnalyzeResponse,
  EcgBeatItem,
  DemoWavInfo,
  RecommendationResponse,
  WavDecodeResponse,
} from '../types';
import { fmt } from '../utils/formatters';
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
  const [demoList, setDemoList] = useState<DemoWavInfo[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Analysis result states
  const [decodeData, setDecodeData] = useState<WavDecodeResponse | null>(null);
  const [analyzeData, setAnalyzeData] = useState<EcgAnalyzeResponse | null>(null);

  // R-Peak Review (Step 3) editable peaks
  const [detectedPeaks, setDetectedPeaks] = useState<number[]>([]);
  const [originalPeaks, setOriginalPeaks] = useState<number[]>([]);

  // Beat Tape selection (Step 4)
  const [selectedBeatIdx, setSelectedBeatIdx] = useState<number>(0);

  // Step 5: Symptom Checklist & Dynamic Recommendations
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [recommendation, setRecommendation] = useState<RecommendationResponse | null>(null);
  const [isUpdatingRec, setIsUpdatingRec] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch demo recordings list on mount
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
  }, []);

  // Handle local file selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      if (file.size > 10 * 1024 * 1024) {
        setErrorMsg('Selected file exceeds maximum allowed size of 10 MB.');
        return;
      }
      setSelectedFile(file);
      setErrorMsg(null);
    }
  };

  // Load a demo recording from the server
  const handleSelectDemo = async (demoId: string) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/wav/demo/${demoId}`);
      if (!res.ok) {
        throw new Error(`Failed to load demo recording (${res.status})`);
      }
      const blob = await res.blob();
      const demoFile = new File([blob], `${demoId}.wav`, { type: 'audio/wav' });
      setSelectedFile(demoFile);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error loading demo audio';
      setErrorMsg(message);
    } finally {
      setIsLoading(false);
    }
  };

  // Run initial intake & analysis
  const handleAnalyzeFile = async () => {
    if (!selectedFile) {
      setErrorMsg('Please select a WAV file or click a demo sample first.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('model', model);
    formData.append('timeline_mode', timelineMode);

    try {
      // 1. Decode & Verify ECG likeness
      const decodeRes = await fetch('/api/wav/decode', {
        method: 'POST',
        body: formData,
      });

      const decodeJson = await decodeRes.json();
      if (!decodeRes.ok) {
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
      setRecommendation(analyzeJson.recommendation || null);
      setSelectedSymptoms([]);
      setSelectedBeatIdx(0);
      setCurrentStep(2); // Advance to Step 2
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to analyze ECG recording.';
      setErrorMsg(message);
    } finally {
      setIsLoading(false);
    }
  };

  // Step 3 Peak Editor Handlers
  const handleRemovePeak = (peakSample: number) => {
    setDetectedPeaks((prev) => prev.filter((p) => p !== peakSample));
  };

  const handleResetPeaks = () => {
    setDetectedPeaks([...originalPeaks]);
  };

  // Step 5: Toggle patient symptoms and update recommendations
  const handleToggleSymptom = async (symptomKey: string) => {
    if (!analyzeData) return;

    const updated = selectedSymptoms.includes(symptomKey)
      ? selectedSymptoms.filter((s) => s !== symptomKey)
      : [...selectedSymptoms, symptomKey];

    setSelectedSymptoms(updated);
    setIsUpdatingRec(true);

    try {
      const res = await fetch('/api/ecg/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rhythm_summary: analyzeData.rhythm_summary,
          symptoms: updated,
          signal_quality: 0.95,
        }),
      });
      if (res.ok) {
        const recJson = await res.json();
        setRecommendation(recJson);
      }
    } catch {
      // Fallback
    } finally {
      setIsUpdatingRec(false);
    }
  };

  // Reset entire flow
  const handleResetFlow = () => {
    setCurrentStep(1);
    setSelectedFile(null);
    setDecodeData(null);
    setAnalyzeData(null);
    setDetectedPeaks([]);
    setOriginalPeaks([]);
    setSelectedSymptoms([]);
    setRecommendation(null);
    setErrorMsg(null);
  };

  return (
    <div className="upload-view-container">
      {/* Header */}
      <header className="upload-header">
        <h2>
          <UploadCloud size={28} /> Upload ECG (WAV) Pipeline
        </h2>
        <p>
          Stateless 5-step single-lead ECG audio analyzer with automated 360 Hz resampling,
          Pan-Tompkins R-peak detection, multi-beat rhythm screening, and evaluation guidance.
        </p>
      </header>

      {/* Stepper Navigation */}
      <nav className="stepper-nav" aria-label="ECG Pipeline Stepper">
        <button
          type="button"
          className={`step-item ${currentStep === 1 ? 'active' : ''} ${currentStep > 1 ? 'completed' : ''}`}
          onClick={() => setCurrentStep(1)}
        >
          <span className="step-badge">{currentStep > 1 ? '✓' : '1'}</span>
          <span className="step-title">1. Upload WAV</span>
        </button>
        <div className="stepper-separator" />

        <button
          type="button"
          className={`step-item ${currentStep === 2 ? 'active' : ''} ${currentStep > 2 ? 'completed' : ''}`}
          onClick={() => analyzeData && setCurrentStep(2)}
          disabled={!analyzeData}
        >
          <span className="step-badge">{currentStep > 2 ? '✓' : '2'}</span>
          <span className="step-title">2. Signal Quality</span>
        </button>
        <div className="stepper-separator" />

        <button
          type="button"
          className={`step-item ${currentStep === 3 ? 'active' : ''} ${currentStep > 3 ? 'completed' : ''}`}
          onClick={() => analyzeData && setCurrentStep(3)}
          disabled={!analyzeData}
        >
          <span className="step-badge">{currentStep > 3 ? '✓' : '3'}</span>
          <span className="step-title">3. R-Peak Review</span>
        </button>
        <div className="stepper-separator" />

        <button
          type="button"
          className={`step-item ${currentStep === 4 ? 'active' : ''} ${currentStep > 4 ? 'completed' : ''}`}
          onClick={() => analyzeData && setCurrentStep(4)}
          disabled={!analyzeData}
        >
          <span className="step-badge">{currentStep > 4 ? '✓' : '4'}</span>
          <span className="step-title">4. Rhythm & Beats</span>
        </button>
        <div className="stepper-separator" />

        <button
          type="button"
          className={`step-item ${currentStep === 5 ? 'active' : ''}`}
          onClick={() => analyzeData && setCurrentStep(5)}
          disabled={!analyzeData}
        >
          <span className="step-badge">5</span>
          <span className="step-title">5. Guidance</span>
        </button>
      </nav>

      {/* Error Banner */}
      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            backgroundColor: '#fdeeee',
            border: '1px solid #f5a6a6',
            borderRadius: '6px',
            color: '#721c24',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px',
          }}
        >
          <AlertTriangle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* STEP 1: UPLOAD WAV */}
      {currentStep === 1 && (
        <section className="upload-card" aria-labelledby="step1-title">
          <h3 id="step1-title" style={{ fontFamily: 'var(--font-serif)', fontSize: '18px' }}>
            Step 1: Select or Upload ECG Audio Recording
          </h3>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '13px' }}>
            Upload a single-lead or two-lead WAV audio file (5.0 to 60.0 seconds, up to 10 MB).
            Arbitrary sampling rates (100 Hz to 48 kHz) will be polyphase-resampled to the MIT-BIH 360 Hz baseline.
          </p>

          {/* Drag & Drop Box */}
          <div
            className="upload-dropzone"
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && fileInputRef.current?.click()}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".wav,audio/wav"
              style={{ display: 'none' }}
              aria-label="Upload WAV File"
            />
            <FileAudio size={42} className="upload-dropzone-icon" />
            <p style={{ fontWeight: 600, fontSize: '14px', margin: 0 }}>
              {selectedFile ? selectedFile.name : 'Click to select or drag and drop a WAV file'}
            </p>
            <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
              {selectedFile
                ? `${(selectedFile.size / 1024).toFixed(1)} KB selected`
                : 'Supports 16/24-bit PCM, 32-bit float WAV (Max 10 MB)'}
            </span>
          </div>

          {/* Quick Demo Samples */}
          <div>
            <label style={{ fontSize: '12px', fontWeight: 600, textTransform: 'uppercase' }}>
              Or Test Immediately with a MIT-BIH Demo Recording:
            </label>
            <div className="demo-chips-container">
              {Array.isArray(demoList) && demoList.map((demo) => (
                <button
                  type="button"
                  key={demo.id}
                  className="demo-chip"
                  onClick={() => handleSelectDemo(demo.id)}
                >
                  ▶ {demo.label}
                </button>
              ))}
            </div>
          </div>

          {/* Pipeline Options */}
          <div className="upload-controls-grid">
            <div className="form-group">
              <label htmlFor="model-select">Inference Model</label>
              <select
                id="model-select"
                value={model}
                onChange={(e) => setModel(e.target.value as 'Random Forest' | '1D-CNN')}
              >
                <option value="Random Forest">Random Forest (Primary DS2 F1: 0.3860)</option>
                <option value="1D-CNN">1D-CNN (Primary DS2 F1: 0.2855)</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="timeline-select">Timeline Mode</label>
              <select
                id="timeline-select"
                value={timelineMode}
                onChange={(e) => setTimelineMode(e.target.value as 'phase2_offline' | 'phase4_causal')}
              >
                <option value="phase2_offline">Phase 2 Offline (R-90 .. R+109, 302.8ms Latency)</option>
                <option value="phase4_causal">Phase 4 Causal (R-199 .. R, 0ms Latency)</option>
              </select>
            </div>
          </div>

          {/* Actions */}
          <div className="step-actions">
            <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
              Stateless in-memory processing: zero disk retention.
            </span>
            <button
              type="button"
              className="btn-primary"
              onClick={handleAnalyzeFile}
              disabled={!selectedFile || isLoading}
            >
              <Play size={16} /> {isLoading ? 'Analyzing Recording...' : 'Decode & Analyze ECG'}
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: SIGNAL QUALITY & ECG-LIKENESS GATE */}
      {currentStep === 2 && decodeData && analyzeData && (
        <section className="upload-card" aria-labelledby="step2-title">
          <h3 id="step2-title" style={{ fontFamily: 'var(--font-serif)', fontSize: '18px' }}>
            Step 2: Signal Quality & Heuristic ECG-Likeness Verification
          </h3>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '13px' }}>
            The intake gate evaluated spectral energy concentration, zero-crossing rate (ZCR),
            and physiological cardiac spacing to verify authentic ECG characteristics.
          </p>

          {/* Metrics Grid */}
          <div className="metrics-grid">
            <div className="metric-stat-card">
              <span className="label">Spectral Band Energy (0.5 - 40 Hz)</span>
              <span className="value">
                {(decodeData.ecg_likeness.band_energy_ratio * 100).toFixed(1)}%
              </span>
              <span className="status status-pass">✓ Threshold: ≥ 50.0% (PASSED)</span>
            </div>

            <div className="metric-stat-card">
              <span className="label">Zero-Crossing Rate (ZCR)</span>
              <span className="value">
                {decodeData.ecg_likeness.zero_crossing_rate.toFixed(3)}
              </span>
              <span className="status status-pass">✓ Threshold: ≤ 0.150 (PASSED)</span>
            </div>

            <div className="metric-stat-card">
              <span className="label">Cardiac Peaks Detected</span>
              <span className="value">
                {decodeData.ecg_likeness.detected_peak_count}
              </span>
              <span className="status status-pass">✓ Spacing: 30 - 220 bpm (PASSED)</span>
            </div>

            <div className="metric-stat-card">
              <span className="label">Resampling & Timing</span>
              <span className="value">
                {decodeData.original_sample_rate} Hz → 360 Hz
              </span>
              <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                Duration: {decodeData.original_duration_seconds}s ({decodeData.num_samples_resampled} samples)
              </span>
            </div>
          </div>

          {/* Resampled Signal Preview */}
          <div>
            <h4 style={{ fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
              Full Resampled Waveform Trace (360 Hz)
            </h4>
            <div className="waveform-canvas-box">
              <svg
                className="waveform-svg"
                viewBox={`0 0 ${analyzeData.signal_samples.length} 100`}
                preserveAspectRatio="none"
              >
                {/* Baseline grid */}
                <line
                  x1="0"
                  y1="50"
                  x2={analyzeData.signal_samples.length}
                  y2="50"
                  stroke="#e0dacf"
                  strokeDasharray="4 4"
                />
                {/* Waveform path */}
                <polyline
                  fill="none"
                  stroke="#386659"
                  strokeWidth="1.5"
                  points={analyzeData.signal_samples
                    .map((val, idx) => `${idx},${50 - val * 22}`)
                    .join(' ')}
                />
              </svg>
            </div>
          </div>

          <div className="step-actions">
            <button type="button" className="btn-secondary" onClick={() => setCurrentStep(1)}>
              <ChevronLeft size={16} /> Back to Upload
            </button>
            <button type="button" className="btn-primary" onClick={() => setCurrentStep(3)}>
              Next: Review R-Peaks <ChevronRight size={16} />
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: R-PEAK REVIEW & EDITOR */}
      {currentStep === 3 && analyzeData && (
        <section className="upload-card" aria-labelledby="step3-title">
          <h3 id="step3-title" style={{ fontFamily: 'var(--font-serif)', fontSize: '18px' }}>
            Step 3: Pan-Tompkins R-Peak Review & Manual Editor
          </h3>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '13px' }}>
            The Pan-Tompkins algorithm detected {detectedPeaks.length} R-peaks across the recording.
            Click on any red circular peak marker to remove a false positive, or click Reset to restore.
          </p>

          <div className="editor-toolbar">
            <span>
              <strong>Detected Peaks:</strong> {detectedPeaks.length} peaks
            </span>
            <span>
              <strong>Estimated Heart Rate:</strong>{' '}
              {detectedPeaks.length > 1
                ? (
                    (60 * 360) /
                    ((detectedPeaks[detectedPeaks.length - 1] - detectedPeaks[0]) /
                      (detectedPeaks.length - 1))
                  ).toFixed(1)
                : '--'}{' '}
              BPM
            </span>
            <button type="button" className="btn-secondary" onClick={handleResetPeaks}>
              <RotateCcw size={14} /> Reset to Auto-Detected
            </button>
          </div>

          {/* Interactive R-Peak Review Canvas */}
          <div className="waveform-canvas-box">
            <svg
              className="waveform-svg"
              viewBox={`0 0 ${analyzeData.signal_samples.length} 100`}
              preserveAspectRatio="none"
            >
              <line
                x1="0"
                y1="50"
                x2={analyzeData.signal_samples.length}
                y2="50"
                stroke="#e0dacf"
                strokeDasharray="4 4"
              />
              <polyline
                fill="none"
                stroke="#2b2118"
                strokeWidth="1.2"
                points={analyzeData.signal_samples
                  .map((val, idx) => `${idx},${50 - val * 22}`)
                  .join(' ')}
              />
              {/* Highlight R-Peaks */}
              {detectedPeaks.map((peakSample, pIdx) => {
                const sampleVal = analyzeData.signal_samples[peakSample] || 0;
                const cy = 50 - sampleVal * 22;
                return (
                  <g
                    key={`peak-${peakSample}`}
                    onClick={() => handleRemovePeak(peakSample)}
                    style={{ cursor: 'pointer' }}
                  >
                    <circle cx={peakSample} cy={cy} r="5" fill="#c5221f" stroke="#ffffff" strokeWidth="1" />
                    <text
                      x={peakSample}
                      y={cy - 8}
                      fontSize="9"
                      fill="#c5221f"
                      textAnchor="middle"
                      fontWeight="bold"
                    >
                      {pIdx + 1}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="step-actions">
            <button type="button" className="btn-secondary" onClick={() => setCurrentStep(2)}>
              <ChevronLeft size={16} /> Back to Quality
            </button>
            <button type="button" className="btn-primary" onClick={() => setCurrentStep(4)}>
              Next: Beat Tape & Rhythm <ChevronRight size={16} />
            </button>
          </div>
        </section>
      )}

      {/* STEP 4: BEAT TAPE & RHYTHM RISK */}
      {currentStep === 4 && analyzeData && (
        <section className="upload-card" aria-labelledby="step4-title">
          <h3 id="step4-title" style={{ fontFamily: 'var(--font-serif)', fontSize: '18px' }}>
            Step 4: Rhythm Summary & Beat Classification Tape
          </h3>

          {/* Rhythm Metrics Cards */}
          <div className="metrics-grid">
            <div className="metric-stat-card">
              <span className="label">Total Beats</span>
              <span className="value">{analyzeData.rhythm_summary.total_beats}</span>
              <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                {analyzeData.rhythm_summary.edge_skipped_reason || `${fmt.metric(analyzeData.duration_seconds, 1)}s recording`}
              </span>
            </div>

            <div className="metric-stat-card">
              <span className="label">Heart Rate</span>
              <span className="value">{fmt.bpm(analyzeData.rhythm_summary.mean_hr_bpm)}</span>
              <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                Range: {fmt.bpm(analyzeData.rhythm_summary.min_hr_bpm)} – {fmt.bpm(analyzeData.rhythm_summary.max_hr_bpm)}
              </span>
            </div>

            <div className="metric-stat-card">
              <span className="label">Recording Level (90th percentile)</span>
              <span
                className="value"
                style={{
                  color:
                    (analyzeData.rhythm_summary.recording_level || analyzeData.rhythm_summary.max_risk_level) === 'HIGH'
                      ? 'var(--color-risk-high)'
                      : (analyzeData.rhythm_summary.recording_level || analyzeData.rhythm_summary.max_risk_level) === 'MODERATE'
                      ? 'var(--color-risk-moderate)'
                      : 'var(--color-risk-low)',
                }}
              >
                {analyzeData.rhythm_summary.recording_level || analyzeData.rhythm_summary.max_risk_level} ({fmt.score(analyzeData.rhythm_summary.recording_level_score ?? analyzeData.rhythm_summary.max_risk_score)})
              </span>
              <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                Highest single beat: {analyzeData.rhythm_summary.highest_beat_level || analyzeData.rhythm_summary.max_risk_level} ({fmt.score(analyzeData.rhythm_summary.highest_beat_score || analyzeData.rhythm_summary.max_risk_score)})
              </span>
              <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                The level describes the recording overall. Flags describe individual beats.
              </span>
            </div>

            <div className="metric-stat-card">
              <span className="label">Ectopic Burden</span>
              <span className="value" style={{ fontSize: '12px', whiteSpace: 'normal', lineHeight: 1.3 }}>
                V: {analyzeData.rhythm_summary.burden_intervals?.V
                  ? fmt.wilson(
                      analyzeData.rhythm_summary.class_counts.V || 0,
                      analyzeData.rhythm_summary.total_beats,
                      analyzeData.rhythm_summary.burden_intervals.V[0],
                      analyzeData.rhythm_summary.burden_intervals.V[1]
                    )
                  : `${fmt.percent(analyzeData.rhythm_summary.burden_percentages.V || 0, 'share', true)}`}
              </span>
              <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                S: {analyzeData.rhythm_summary.burden_intervals?.S
                  ? fmt.wilson(
                      analyzeData.rhythm_summary.class_counts.S || 0,
                      analyzeData.rhythm_summary.total_beats,
                      analyzeData.rhythm_summary.burden_intervals.S[0],
                      analyzeData.rhythm_summary.burden_intervals.S[1]
                    )
                  : `${fmt.percent(analyzeData.rhythm_summary.burden_percentages.S || 0, 'share', true)}`}
              </span>
            </div>
          </div>

          {/* Horizontal Beat Tape */}
          <div>
            <h4 style={{ fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
              Sequential Beat Tape (Click a card to inspect waveform details):
            </h4>
            <div className="beat-tape-container">
              {analyzeData.beats.map((beat) => (
                <div
                  key={`tape-beat-${beat.beat_index}`}
                  className={`beat-tape-card ${selectedBeatIdx === beat.beat_index ? 'selected' : ''}`}
                  onClick={() => setSelectedBeatIdx(beat.beat_index)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                      #{beat.beat_index + 1} ({fmt.metric(beat.time_seconds, 2)}s)
                    </span>
                    <span className={`beat-class-pill class-pill-${beat.predicted_class}`}>
                      {beat.predicted_class}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 600 }}>
                    Risk: {fmt.score(beat.risk_score)} ({beat.risk_level})
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                    Certainty: {fmt.certainty(beat.certainty, beat.certainty_label)}
                  </div>
                  <div style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>
                    RR: {fmt.score(beat.rr_prev, 0)} / {beat.rr_next !== null && beat.rr_next !== undefined ? fmt.score(beat.rr_next, 0) : '--'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Single Beat Inspection Box (W-07, W-02, W-03, W-05) */}
          {analyzeData.beats[selectedBeatIdx] && (() => {
            const beat = analyzeData.beats[selectedBeatIdx];
            const win = beat.waveform || [];
            const minV = win.length > 0 ? Math.min(...win) : -2;
            const maxV = win.length > 0 ? Math.max(...win) : 2;
            const rangeV = Math.max(1e-4, maxV - minV);
            const svgPoints = win.map((v, idx) => `${(idx / Math.max(1, win.length - 1)) * 400},${80 - ((v - minV) / rangeV) * 70 - 5}`).join(' ');
            const rOffset = beat.r_peak_offset ?? (timelineMode === 'phase2_offline' ? 90 : 199);
            const rX = (rOffset / Math.max(1, win.length - 1)) * 400;

            const qrsOnsetX = beat.qrs_onset_sample !== null && beat.qrs_onset_sample !== undefined
              ? (beat.qrs_onset_sample / Math.max(1, win.length - 1)) * 400
              : null;
            const qrsOffsetX = beat.qrs_offset_sample !== null && beat.qrs_offset_sample !== undefined
              ? (beat.qrs_offset_sample / Math.max(1, win.length - 1)) * 400
              : null;

            return (
              <div
                style={{
                  backgroundColor: 'var(--color-surface-elevated)',
                  padding: '16px',
                  borderRadius: '6px',
                  border: '1px solid var(--color-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <h4 style={{ fontSize: '14px', fontWeight: 600, margin: 0 }}>
                    Beat #{selectedBeatIdx + 1} Detailed Breakdown ({fmt.metric(beat.time_seconds, 2)}s)
                  </h4>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: '12px', padding: '4px 10px' }}
                    onClick={() => {
                      if (onOpenBeatInCheckHeartbeat) {
                        onOpenBeatInCheckHeartbeat(beat, model, timelineMode);
                      }
                    }}
                  >
                    Open this beat in Check a Heartbeat
                  </button>
                </div>

                {/* 200-sample waveform SVG preview */}
                {win.length > 0 && (
                  <div style={{ backgroundColor: 'var(--color-surface)', padding: '8px', borderRadius: '4px', border: '1px solid var(--color-border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--color-text-muted)', marginBottom: '4px' }}>
                      <span>Window: {win.length} samples (R at offset {rOffset})</span>
                      <span style={{ color: 'var(--color-risk-high)' }}>--- R-peak marker</span>
                    </div>
                    <svg viewBox="0 0 400 80" style={{ width: '100%', height: '80px', display: 'block' }}>
                      {qrsOnsetX !== null && qrsOffsetX !== null && qrsOffsetX > qrsOnsetX && (
                        <rect
                          x={qrsOnsetX}
                          y="0"
                          width={qrsOffsetX - qrsOnsetX}
                          height="80"
                          fill="rgba(59, 130, 246, 0.15)"
                        />
                      )}
                      <line x1="0" y1="40" x2="400" y2="40" stroke="var(--color-border)" strokeWidth="0.5" strokeDasharray="2,2" />
                      <line x1={rX} y1="0" x2={rX} y2="80" stroke="var(--color-risk-high)" strokeDasharray="3,3" strokeWidth="1.5" />
                      <polyline points={svgPoints} fill="none" stroke="var(--color-primary)" strokeWidth="1.5" />
                    </svg>
                  </div>
                )}

                {/* Calibrated Probability Bars */}
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                    Model Probabilities:
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(80px, 1fr))', gap: '8px' }}>
                    {(['N', 'S', 'V', 'F', 'Q'] as const).map((cls) => {
                      const p = beat.probabilities?.[cls] || 0;
                      return (
                        <div key={cls} style={{ fontSize: '11px', backgroundColor: 'var(--color-surface)', padding: '6px', borderRadius: '4px', border: '1px solid var(--color-border-subtle)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                            <span className={`beat-class-pill class-pill-${cls}`}>{cls}</span>
                            <span>{fmt.percent(p, 'accuracy')}</span>
                          </div>
                          <div style={{ width: '100%', height: '4px', backgroundColor: 'var(--color-border)', borderRadius: '2px', overflow: 'hidden' }}>
                            <div style={{ width: `${Math.min(100, Math.max(0, p * 100))}%`, height: '100%', backgroundColor: `var(--color-class-${cls.toLowerCase()})` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Key Metrics Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', fontSize: '12px' }}>
                  <div style={{ backgroundColor: 'var(--color-surface)', padding: '8px', borderRadius: '4px', border: '1px solid var(--color-border-subtle)' }}>
                    <strong>Classification & Certainty:</strong>
                    <div>Class: <span className={`beat-class-pill class-pill-${beat.predicted_class}`}>{beat.predicted_class}</span></div>
                    <div>Certainty: {fmt.certainty(beat.certainty, beat.certainty_label)}</div>
                    <div>Model probability for {beat.predicted_class}: {fmt.percent(beat.predicted_class_probability ?? beat.confidence, 'accuracy')}</div>
                  </div>

                  <div style={{ backgroundColor: 'var(--color-surface)', padding: '8px', borderRadius: '4px', border: '1px solid var(--color-border-subtle)' }}>
                    <strong>Estimated QRS width (algorithm estimate):</strong>
                    <div>{fmt.ms(beat.qrs_duration_ms)}</div>
                    <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                      Median {fmt.ms(beat.qrs_reference_median || 30.56)}, IQR {fmt.ms(beat.qrs_reference_iqr || 50.0)}, robust z = {beat.qrs_robust_z ?? 'N/A'}
                    </div>
                    <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', margin: '2px 0 0 0' }}>
                      Compared with normal beats in the training data, not a clinical measurement.
                    </p>
                  </div>

                  <div style={{ backgroundColor: 'var(--color-surface)', padding: '8px', borderRadius: '4px', border: '1px solid var(--color-border-subtle)' }}>
                    <strong>FWHM & Morphology:</strong>
                    <div>FWHM: {beat.fwhm_ms !== null && beat.fwhm_ms !== undefined ? fmt.ms(beat.fwhm_ms) : (timelineMode === 'phase4_causal' ? 'N/A (Causal Mode)' : 'N/A')}</div>
                    <div>Morphology score: {fmt.score(beat.morphology_score, 2)}</div>
                    <div>Risk score: {fmt.score(beat.risk_score)} ({beat.risk_level})</div>
                  </div>

                  <div style={{ backgroundColor: 'var(--color-surface)', padding: '8px', borderRadius: '4px', border: '1px solid var(--color-border-subtle)' }}>
                    <strong>Components (A / I / M):</strong>
                    <div>Model Severity (A, 60%): {fmt.score(beat.risk_components?.model_severity_A, 2)}</div>
                    <div>Irregularity (I, 25%): {fmt.score(beat.risk_components?.rhythm_irregularity_I, 2)}</div>
                    <div>Morphology (M, 15%): {fmt.score(beat.risk_components?.morphology_deviation_M, 2)}</div>
                  </div>

                  <div style={{ backgroundColor: 'var(--color-surface)', padding: '8px', borderRadius: '4px', border: '1px solid var(--color-border-subtle)' }}>
                    <strong>Rhythm Metrics:</strong>
                    <div>PI: {fmt.score(beat.rhythm_metrics?.prematurity_index, 2)}</div>
                    <div>PR: {timelineMode === 'phase4_causal' ? 'N/A (Requires future signal)' : fmt.score(beat.rhythm_metrics?.pause_ratio_PR, 2)}</div>
                    <div>SR: {timelineMode === 'phase4_causal' ? 'N/A (Requires future signal)' : fmt.score(beat.rhythm_metrics?.pair_sum_ratio_SR, 2)}</div>
                    <div>Pattern: {beat.rhythm_metrics?.pause_pattern_label || 'Normal'}</div>
                  </div>

                  <div style={{ backgroundColor: 'var(--color-surface)', padding: '8px', borderRadius: '4px', border: '1px solid var(--color-border-subtle)' }}>
                    <strong>Signal Quality & Reliability:</strong>
                    <div>Quality (Q): {fmt.score(beat.signal_quality_details?.quality_score, 2)}</div>
                    <div>DS2 Precision ({beat.predicted_class}): {fmt.percent(beat.model_reliability?.ds2_precision || 0, 'accuracy')}</div>
                    <div>DS2 Recall ({beat.predicted_class}): {fmt.percent(beat.model_reliability?.ds2_recall || 0, 'accuracy')}</div>
                  </div>
                </div>

                {beat.model_reliability?.low_recall_warning && (
                  <div style={{ padding: '6px 10px', backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--color-risk-high)', borderRadius: '4px', fontSize: '11px', color: 'var(--color-risk-high)' }}>
                    <strong>Notice:</strong> {beat.model_reliability.low_recall_warning}
                  </div>
                )}
              </div>
            );
          })()}

          <div className="step-actions">
            <button type="button" className="btn-secondary" onClick={() => setCurrentStep(3)}>
              <ChevronLeft size={16} /> Back to R-Peaks
            </button>
            <button type="button" className="btn-primary" onClick={() => setCurrentStep(5)}>
              Next: Review Guidance <ChevronRight size={16} />
            </button>
          </div>
        </section>
      )}

      {/* STEP 5: RECOMMENDATIONS & REPORT EXPORT */}
      {currentStep === 5 && analyzeData && recommendation && (
        <section className="upload-card" aria-labelledby="step5-title">
          <h3 id="step5-title" style={{ fontFamily: 'var(--font-serif)', fontSize: '18px' }}>
            Step 5: Review Guidance, Symptom Escalation & Report Export
          </h3>

          {/* Triage Banner */}
          <div className={`triage-banner ${recommendation.triage_tier}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldAlert size={24} />
              <span className="triage-tier-title">{recommendation.title}</span>
            </div>
            <p className="triage-action-text">{recommendation.primary_action}</p>
            <span style={{ fontSize: '12px' }}>
              <strong>Recommended Timeframe:</strong> {recommendation.recommended_timeframe}
            </span>
          </div>

          {/* Interactive Symptom Checklist */}
          <div>
            <h4 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '4px' }}>
              Optional Symptom Checklist (Interactive Evaluation Escalation)
              {isUpdatingRec && (
                <span style={{ fontSize: '11px', color: 'var(--color-primary)', fontWeight: 'normal', marginLeft: '8px' }}>
                  (Re-evaluating recommendations...)
                </span>
              )}
            </h4>
            <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
              Check any symptoms experienced during or around the recording. Red-flag symptoms escalate
              evaluation urgency immediately without modifying the objective model risk score R.
            </p>

            <div className="symptom-checklist">
              <label className="symptom-label red-flag">
                <input
                  type="checkbox"
                  checked={selectedSymptoms.includes('chest_pain')}
                  onChange={() => handleToggleSymptom('chest_pain')}
                />
                <span>
                  <strong>Chest pain, tightness, or pressure</strong> (Red Flag → Immediate Emergency)
                </span>
              </label>

              <label className="symptom-label red-flag">
                <input
                  type="checkbox"
                  checked={selectedSymptoms.includes('syncope')}
                  onChange={() => handleToggleSymptom('syncope')}
                />
                <span>
                  <strong>Fainting (syncope) or sudden loss of consciousness</strong> (Red Flag → Emergency)
                </span>
              </label>

              <label className="symptom-label red-flag">
                <input
                  type="checkbox"
                  checked={selectedSymptoms.includes('severe_dyspnea')}
                  onChange={() => handleToggleSymptom('severe_dyspnea')}
                />
                <span>
                  <strong>Severe shortness of breath at rest</strong> (Red Flag → Emergency)
                </span>
              </label>

              <label className="symptom-label">
                <input
                  type="checkbox"
                  checked={selectedSymptoms.includes('palpitations')}
                  onChange={() => handleToggleSymptom('palpitations')}
                />
                <span>
                  <strong>Noticeable palpitations or racing heart</strong> (Elective Review)
                </span>
              </label>
            </div>
          </div>

          {/* Evaluation Rationale */}
          <div>
            <h4 style={{ fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
              Evaluation Rationale:
            </h4>
            <ul style={{ paddingLeft: '20px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {recommendation.clinical_rationale.map((item, idx) => (
                <li key={`rat-${idx}`}>{item}</li>
              ))}
            </ul>
          </div>

          {/* Technical Blindspots & Notes */}
          {recommendation.technical_notes.length > 0 && (
            <div
              style={{
                backgroundColor: 'var(--color-surface-elevated)',
                padding: '12px 16px',
                borderRadius: '6px',
                border: '1px solid var(--color-border)',
                fontSize: '12px',
              }}
            >
              <strong>Technical & Model Reliability Notes:</strong>
              <ul style={{ paddingLeft: '18px', marginTop: '4px' }}>
                {recommendation.technical_notes.map((note, idx) => (
                  <li key={`tech-${idx}`}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Academic Prototype Disclaimer */}
          <div
            style={{
              padding: '12px 16px',
              backgroundColor: '#fffdfa',
              border: '1px solid var(--color-border)',
              borderRadius: '6px',
              fontSize: '11px',
              color: 'var(--color-text-muted)',
            }}
          >
            <strong>Mandatory Academic Disclaimer:</strong> {recommendation.disclaimer}
          </div>

          {/* Export & Navigation Actions */}
          <div className="step-actions">
            <div style={{ display: 'flex', gap: '8px' }}>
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
                  const blob = new Blob([JSON.stringify(analyzeData, null, 2)], {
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
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="btn-secondary" onClick={() => setCurrentStep(4)}>
                <ChevronLeft size={16} /> Back to Beats
              </button>
              <button type="button" className="btn-primary" onClick={handleResetFlow}>
                <RotateCcw size={16} /> Analyze Another Recording
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
