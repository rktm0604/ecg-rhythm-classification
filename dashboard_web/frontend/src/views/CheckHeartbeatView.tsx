import React, { useState, useEffect, useMemo, ChangeEvent } from 'react';
import {
  Activity,
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  CheckCircle,
  ClipboardPaste,
  Clock,
  Cpu,
  HelpCircle,
  Info,
  Play,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
  ReferenceArea,
  Tooltip,
} from 'recharts';
import {
  AnalyzeResponse,
  SampleBeat,
  SamplesResponse,
} from '../types';
import classInfo from '../data/class_info.json';
import './CheckHeartbeatView.css';

const CLASS_FULL_NAMES: Record<string, string> = classInfo.class_names;

const CLASS_COLORS: Record<string, string> = {
  N: 'var(--color-class-n)',
  S: 'var(--color-class-s)',
  V: 'var(--color-class-v)',
  F: 'var(--color-class-f)',
  Q: 'var(--color-class-q)',
};

export interface CheckHeartbeatViewProps {
  initialBeat?: {
    waveform: number[];
    rr_prev: number;
    rr_next?: number | null;
    rr_local?: number | null;
    model_name?: string;
    timeline_mode?: string;
  } | null;
}

export const CheckHeartbeatView: React.FC<CheckHeartbeatViewProps> = ({ initialBeat }) => {
  // Input configuration states
  const [model, setModel] = useState<string>(initialBeat?.model_name || 'Random Forest');
  const [experiment, setExperiment] = useState<'phase2_offline' | 'phase4_causal'>(
    (initialBeat?.timeline_mode as any) || 'phase2_offline'
  );
  const [rrPrev, setRrPrev] = useState<number>(initialBeat?.rr_prev || 280);
  const [rrNext, setRrNext] = useState<number>(initialBeat?.rr_next || 280);
  const [rrLocal, setRrLocal] = useState<number>(initialBeat?.rr_local || 280);
  const [waveformText, setWaveformText] = useState<string>(
    initialBeat?.waveform ? initialBeat.waveform.join(', ') : ''
  );
  const [selectedSampleId, setSelectedSampleId] = useState<string>('');

  // Sample beats state
  const [samples, setSamples] = useState<SampleBeat[]>([]);
  const [samplesLoading, setSamplesLoading] = useState<boolean>(true);

  // Analysis result states
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // 1. Fetch sample beats on mount and whenever inference model changes (CR-02)
  useEffect(() => {
    let isMounted = true;
    const fetchSamples = async () => {
      setSamplesLoading(true);
      try {
        const res = await fetch(`/api/samples?model=${encodeURIComponent(model)}`);
        if (res.ok && isMounted) {
          const data: SamplesResponse = await res.json();
          setSamples(data.samples);
          if (data.samples.length > 0 && !selectedSampleId) {
            // Default to Normal beat
            const normalSample = data.samples.find((s) => s.true_class === 'N') || data.samples[0];
            loadSampleBeat(normalSample);
          }
        }
      } catch (err) {
        console.error('Failed to load sample beats:', err);
      } finally {
        if (isMounted) setSamplesLoading(false);
      }
    };

    fetchSamples();
    return () => {
      isMounted = false;
    };
  }, [model]);

  // Load a sample beat into form
  const loadSampleBeat = (sample: SampleBeat) => {
    setSelectedSampleId(sample.id);
    setWaveformText(sample.waveform.join(', '));
    setRrPrev(sample.rr_prev || 280);
    setRrNext(sample.rr_next || 280);
    setRrLocal(sample.rr_local || 280);
  };

  // Parse waveform samples from textarea
  const parsedWaveform = useMemo<number[]>(() => {
    if (!waveformText.trim()) return [];
    return waveformText
      .split(/[\s,]+/)
      .map((v) => parseFloat(v))
      .filter((v) => !isNaN(v));
  }, [waveformText]);

  // Handle CSV / text file upload
  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setWaveformText(content);
        setSelectedSampleId('');
      }
    };
    reader.readAsText(file);
  };

  // Run beat analysis API call
  const handleAnalyze = async () => {
    if (parsedWaveform.length !== 200) {
      setError(`Waveform must have exactly 200 samples (found ${parsedWaveform.length}).`);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload = {
        model,
        experiment,
        waveform: parsedWaveform,
        rr_prev: Number(rrPrev),
        rr_next: experiment === 'phase4_causal' ? null : Number(rrNext),
        rr_local: Number(rrLocal),
      };

      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error?.message || `Analysis failed (HTTP ${res.status})`);
      }

      const data: AnalyzeResponse = await res.json();
      setAnalysis(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown analysis error';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Auto-run analysis on initial sample load if not yet analyzed
  useEffect(() => {
    if (!analysis && parsedWaveform.length === 200 && !loading && !error) {
      handleAnalyze();
    }
  }, [parsedWaveform.length]);

  // Prepare chart data points
  const chartData = useMemo(() => {
    const wf = analysis?.normalized_waveform || parsedWaveform;
    return wf.map((val, idx) => ({
      sample: idx,
      voltage: Number(val.toFixed(4)),
    }));
  }, [analysis?.normalized_waveform, parsedWaveform]);

  // Center R-peak index: 90 for Offline, 199 for Causal
  const rPeakIndex = experiment === 'phase2_offline' ? 90 : 199;

  // Render appropriate risk icon
  const getRiskIcon = (level: string) => {
    switch (level) {
      case 'LOW':
        return <CheckCircle size={28} />;
      case 'MODERATE':
        return <AlertCircle size={28} />;
      case 'HIGH':
        return <AlertOctagon size={28} />;
      case 'INCONCLUSIVE':
      default:
        return <AlertTriangle size={28} />;
    }
  };

  return (
    <div className="check-heartbeat-view">
      {/* 1. Header */}
      <div className="ch-header">
        <div className="ch-title-row">
          <h2 className="ch-title">Check a Heartbeat</h2>
          <span className="phase-pill">Interactive Beat Analyzer</span>
        </div>
        <p className="ch-subtitle">
          Input individual ECG waveforms and RR intervals to evaluate five-class AAMI rhythm predictions,
          mathematical waveform features, signal quality, and multi-component risk scoring.
        </p>
      </div>

      {/* 2. Main Two-Column Layout */}
      <div className="ch-main-grid">
        {/* Left Column: Beat Configuration & Inputs */}
        <div className="ch-input-card">
          <h3 className="ch-section-heading">
            <Cpu size={18} /> Beat Configuration
          </h3>

          {/* Model Toggle */}
          <div className="ch-control-group">
            <label htmlFor="ch-model-select" className="ch-control-label">
              Inference Model
            </label>
            <select
              id="ch-model-select"
              className="ch-select"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              <option value="Random Forest">Random Forest (DS2 F1: 0.3860)</option>
              <option value="1D-CNN">1D-CNN (DS2 F1: 0.2855)</option>
            </select>
          </div>

          {/* Timeline Mode Toggle */}
          <div className="ch-control-group">
            <label htmlFor="ch-experiment-select" className="ch-control-label">
              Timeline Mode
            </label>
            <select
              id="ch-experiment-select"
              className="ch-select"
              value={experiment}
              onChange={(e) => setExperiment(e.target.value as 'phase2_offline' | 'phase4_causal')}
            >
              <option value="phase2_offline">Phase 2 Offline (R-90..R+109, 302.8ms Latency)</option>
              <option value="phase4_causal">Phase 4 Causal (R-199..R, 0ms Real-Time)</option>
            </select>
          </div>

          {/* Sample Beat Selector Chips */}
          <div className="ch-control-group">
            <label className="ch-control-label">Preset DS2 Sample Beats</label>
            <div className="sample-chips-row">
              {samples.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`sample-chip ${selectedSampleId === s.id ? 'active' : ''}`}
                  onClick={() => loadSampleBeat(s)}
                  title={s.label}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      backgroundColor: CLASS_COLORS[s.true_class] || '#888',
                      flexShrink: 0,
                    }}
                  />
                  {s.label || `true ${s.true_class} - record ${s.record} - beat ${s.beat_number} - model predicted ${s.predicted_class}`}
                </button>
              ))}
              {samplesLoading && <span style={{ fontSize: 'var(--font-size-xs)' }}>Loading samples...</span>}
            </div>
          </div>

          {/* RR Intervals Input */}
          <div className="ch-control-group">
            <label className="ch-control-label">RR Intervals (Samples at 360 Hz)</label>
            <div className="rr-inputs-grid">
              <div className="rr-input-box">
                <label htmlFor="rr-prev-input">RR Prev</label>
                <input
                  id="rr-prev-input"
                  type="number"
                  value={rrPrev}
                  onChange={(e) => setRrPrev(Number(e.target.value))}
                />
              </div>

              <div className="rr-input-box">
                <label htmlFor="rr-next-input">RR Next</label>
                <input
                  id="rr-next-input"
                  type="number"
                  value={experiment === 'phase4_causal' ? '' : rrNext}
                  disabled={experiment === 'phase4_causal'}
                  placeholder={experiment === 'phase4_causal' ? 'N/A' : '280'}
                  onChange={(e) => setRrNext(Number(e.target.value))}
                />
              </div>

              <div className="rr-input-box">
                <label htmlFor="rr-local-input">RR Local</label>
                <input
                  id="rr-local-input"
                  type="number"
                  value={rrLocal}
                  onChange={(e) => setRrLocal(Number(e.target.value))}
                />
              </div>
            </div>
            {experiment === 'phase4_causal' && (
              <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                * Future RR interval disabled in Causal mode (0 ms real-time).
              </span>
            )}
          </div>

          {/* Waveform Samples Input & Upload (CR-21) */}
          <div className="ch-control-group">
            <div className="waveform-controls-header">
              <label htmlFor="waveform-input" className="ch-control-label">
                Waveform Samples
              </label>
              <div className="waveform-action-buttons">
                <span className={`sample-count-badge ${parsedWaveform.length === 200 ? 'valid' : 'invalid'}`}>
                  {parsedWaveform.length} / 200 samples
                </span>
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={async () => {
                    try {
                      const text = await navigator.clipboard.readText();
                      if (text) {
                        setWaveformText(text);
                        setSelectedSampleId('');
                      }
                    } catch (err) {
                      console.warn('Clipboard read failed:', err);
                    }
                  }}
                  title="Paste waveform samples from clipboard"
                >
                  <ClipboardPaste size={12} /> Paste
                </button>
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={() => {
                    setWaveformText('');
                    setSelectedSampleId('');
                  }}
                  title="Clear waveform textarea"
                >
                  <Trash2 size={12} /> Clear
                </button>
                <label
                  htmlFor="csv-upload"
                  className="text-action-btn upload-btn"
                  title="Upload CSV or text file"
                >
                  <Upload size={12} /> Upload CSV
                  <input
                    id="csv-upload"
                    type="file"
                    accept=".csv,.txt"
                    style={{ display: 'none' }}
                    onChange={handleFileUpload}
                  />
                </label>
              </div>
            </div>
            <textarea
              id="waveform-input"
              className="waveform-textarea"
              value={waveformText}
              onChange={(e) => {
                setWaveformText(e.target.value);
                setSelectedSampleId('');
              }}
              placeholder="Paste 200 numerical values separated by spaces, commas, tabs, or newlines..."
            />
            <div className="waveform-zscore-note">
              <Info size={13} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Input values are standard z-scored (mean 0, std 1) by the serving transform; raw mV or arbitrary amplitude scales are automatically normalized.
              </span>
            </div>
          </div>

          {/* Action Button */}
          <button
            type="button"
            className="analyze-primary-btn"
            onClick={handleAnalyze}
            disabled={loading || parsedWaveform.length !== 200}
          >
            {loading ? (
              <>
                <Activity className="animate-spin" size={18} />
                Analyzing Heartbeat...
              </>
            ) : (
              <>
                <Play size={18} />
                Analyze Heartbeat
              </>
            )}
          </button>
        </div>

        {/* Right Column: Waveform Plot & Analysis Results */}
        <div className="ch-results-col">
          {/* Error Banner */}
          {error && (
            <div className="warning-alert-card" style={{ borderLeftColor: 'var(--color-error)' }}>
              <AlertTriangle className="warning-alert-icon" style={{ color: 'var(--color-error)' }} size={24} />
              <div className="warning-alert-content">
                <h4 className="warning-alert-title" style={{ color: 'var(--color-error)' }}>Analysis Error</h4>
                <p className="warning-alert-text">{error}</p>
              </div>
            </div>
          )}

          {/* 3. Waveform Visualizer Card */}
          <div className="waveform-visualizer-card">
            <div className="waveform-header">
              <h4 className="ch-section-heading" style={{ fontSize: 'var(--font-size-base)' }}>
                <Activity size={16} /> 200-Sample Waveform Trace
              </h4>
              <div className="waveform-annotations-legend">
                <span className="legend-item">
                  <span className="legend-color-dot" style={{ backgroundColor: 'var(--ecg-stroke)' }} />
                  ECG Trace
                </span>
                <span className="legend-item">
                  <span className="legend-color-dot" style={{ backgroundColor: 'var(--color-secondary)' }} />
                  R-peak (Sample {rPeakIndex})
                </span>
                <span className="legend-item">
                  <span className="legend-color-dot" style={{ backgroundColor: 'var(--color-primary)', opacity: 0.3 }} />
                  QRS Complex Window
                </span>
              </div>
            </div>

            <div className="waveform-chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 12, right: 16, bottom: 8, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" opacity={0.35} />
                  <XAxis
                    dataKey="sample"
                    ticks={[0, 20, 40, 60, 80, 90, 100, 120, 140, 160, 180, 199]}
                    tickFormatter={(val) => {
                      const ms = Math.round(((val - rPeakIndex) / 360) * 1000);
                      return `${val} (${ms >= 0 ? '+' : ''}${ms}ms)`;
                    }}
                    stroke="var(--color-text-muted)"
                    fontSize={9}
                    tickLine={true}
                  />
                  <YAxis
                    stroke="var(--color-text-muted)"
                    fontSize={10}
                    tickLine={false}
                    domain={['auto', 'auto']}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        const ms = Math.round(((data.sample - rPeakIndex) / 360) * 1000);
                        return (
                          <div
                            style={{
                              backgroundColor: 'var(--color-surface)',
                              border: '1px solid var(--color-border)',
                              borderRadius: 'var(--radius-sm)',
                              padding: '6px 10px',
                              fontSize: '11px',
                              boxShadow: 'var(--shadow-card)',
                            }}
                          >
                            <div style={{ fontWeight: 600 }}>Sample {data.sample}</div>
                            <div style={{ color: 'var(--color-text-muted)' }}>
                              Time: {ms >= 0 ? `+${ms}` : ms} ms (re R-peak)
                            </div>
                            <div style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                              Voltage: {data.voltage.toFixed(4)}
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  {/* Baseline reference */}
                  <ReferenceLine y={0} stroke="var(--color-border)" strokeDasharray="3 3" />
                  {/* R-Peak center marker */}
                  <ReferenceLine
                    x={rPeakIndex}
                    stroke="var(--color-secondary)"
                    strokeWidth={2}
                    label={{
                      value: 'R-Peak',
                      position: 'top',
                      fill: 'var(--color-secondary)',
                      fontSize: 10,
                      fontWeight: 700,
                    }}
                  />
                  {/* Shaded QRS zone aligned with derivative onset/offset */}
                  {experiment === 'phase2_offline' && (
                    <ReferenceArea
                      x1={analysis?.waveform_analysis?.qrs_onset_sample != null ? analysis.waveform_analysis.qrs_onset_sample : 75}
                      x2={analysis?.waveform_analysis?.qrs_offset_sample != null ? analysis.waveform_analysis.qrs_offset_sample : 105}
                      fill="var(--color-primary)"
                      fillOpacity={0.08}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="voltage"
                    stroke="var(--ecg-stroke)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 4. Analysis Results Summary */}
          {analysis && (
            <>
              {/* Classification & Risk Badge Overview */}
              <div className="analysis-overview-card">
                <div className="analysis-top-row">
                  {/* Predicted Class Card */}
                  <div className="pred-class-box">
                    <div>
                      <span className="ch-control-label">Predicted AAMI Class</span>
                      <div className="pred-class-badge-lg" style={{ marginTop: 'var(--space-2)' }}>
                        <div
                          className="pred-class-symbol"
                          style={{
                            backgroundColor: CLASS_COLORS[analysis.predicted_class] || 'var(--color-primary)',
                          }}
                        >
                          {analysis.predicted_class}
                        </div>
                        <div>
                          <h4 className="pred-class-name">
                            {CLASS_FULL_NAMES[analysis.predicted_class] || analysis.predicted_class}
                          </h4>
                          <p className="pred-class-sub">
                            Model: {analysis.model_name} · {analysis.experiment}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="entropy-confidence-row">
                      <span>
                        Entropy H: <strong>{analysis.normalized_entropy.toFixed(3)}</strong>
                      </span>
                      <span>
                        Confidence C: <strong>{analysis.risk.confidence_score.toFixed(3)}</strong> (
                        {analysis.risk.confidence_level})
                      </span>
                    </div>
                  </div>

                  {/* 3-Level Risk Category Card */}
                  <div
                    className={`risk-badge-card risk-${analysis.risk.risk_level.toLowerCase()}`}
                    role="region"
                    aria-label={`Risk Level: ${analysis.risk.risk_level}`}
                  >
                    <div className="risk-badge-header">
                      <div className="risk-level-title">
                        {getRiskIcon(analysis.risk.risk_level)}
                        <span>{analysis.risk.level_text}</span>
                      </div>
                      <div className="risk-score-display">
                        <span className="risk-score-number tabular-nums">
                          {Math.round(analysis.risk.risk_score)}
                        </span>
                        <span className="risk-score-max">/ 100</span>
                      </div>
                    </div>

                    <p className="risk-interpretation-note">
                      <strong>Context Note:</strong> {analysis.risk.interpretation_note}
                    </p>
                  </div>
                </div>

                {/* Calibrated Probability Distribution Bars */}
                <div className="prob-bars-grid">
                  <span className="ch-control-label">Calibrated Probability Distribution</span>
                  {['N', 'S', 'V', 'F', 'Q'].map((cls) => {
                    const prob = analysis.probabilities[cls] || 0;
                    const pct = (prob * 100).toFixed(1);
                    return (
                      <div key={cls} className="prob-bar-row">
                        <div className="prob-bar-label">
                          <span
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              backgroundColor: CLASS_COLORS[cls],
                            }}
                          />
                          <span>Class {cls}</span>
                        </div>
                        <div className="prob-bar-track">
                          <div
                            className="prob-bar-fill"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: CLASS_COLORS[cls],
                            }}
                          />
                        </div>
                        <div className="prob-bar-val">{pct}%</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 5. "Why" Mathematical Decomposition Panel */}
              <div className="decomp-card">
                <h4 className="ch-section-heading">
                  <HelpCircle size={18} /> "Why" Risk Component Decomposition
                </h4>

                <div className="decomp-formula-banner">
                  <span>
                    <strong>Formula:</strong> R = 100 × [0.60·A + 0.25·I + 0.15·M]
                  </span>
                  <span>
                    R = 100 × [0.60({analysis.risk.components.model_severity_A.toFixed(2)}) + 0.25({analysis.risk.components.rhythm_irregularity_I.toFixed(2)}) + 0.15({analysis.risk.components.morphology_deviation_M.toFixed(2)})] = {Math.round(analysis.risk.risk_score)}
                  </span>
                </div>

                <div className="decomp-components-grid">
                  {/* Model Severity A */}
                  <div className="decomp-item-box">
                    <div className="decomp-item-header">
                      <span className="decomp-item-title">Model Severity (A)</span>
                      <span className="decomp-weight-badge">Weight 60%</span>
                    </div>
                    <div className="decomp-item-value tabular-nums">
                      {analysis.risk.components.model_severity_A.toFixed(3)}
                    </div>
                    <p className="decomp-item-desc">
                      Weighted sum of ectopic probabilities (PV × 1.0 + PS × 0.7 + PF × 0.6 + PQ × 0.5).
                    </p>
                  </div>

                  {/* Rhythm Irregularity I */}
                  <div className="decomp-item-box">
                    <div className="decomp-item-header">
                      <span className="decomp-item-title">Rhythm Irregularity (I)</span>
                      <span className="decomp-weight-badge">Weight 25%</span>
                    </div>
                    <div className="decomp-item-value tabular-nums">
                      {analysis.risk.components.rhythm_irregularity_I.toFixed(3)}
                    </div>
                    <p className="decomp-item-desc">
                      Prematurity Index (PI): {analysis.waveform_analysis.prematurity_index.toFixed(2)}
                      {analysis.waveform_analysis.pause_ratio_PR != null && (
                        <> · Pause Ratio (PR): {analysis.waveform_analysis.pause_ratio_PR.toFixed(2)} · Pair-Sum (SR): {analysis.waveform_analysis.pair_sum_ratio_SR?.toFixed(2)}</>
                      )}
                      {analysis.waveform_analysis.pause_pattern_label && (
                        <span style={{ display: 'block', fontStyle: 'italic', marginTop: 2 }}>
                          {analysis.waveform_analysis.pause_pattern_label}
                        </span>
                      )}
                    </p>
                  </div>

                  {/* Morphology Deviation M */}
                  <div className="decomp-item-box">
                    <div className="decomp-item-header">
                      <span className="decomp-item-title">Morphology (M)</span>
                      <span className="decomp-weight-badge">Weight 15%</span>
                    </div>
                    <div className="decomp-item-value tabular-nums">
                      {analysis.risk.components.morphology_deviation_M.toFixed(3)}
                    </div>
                    <p className="decomp-item-desc">
                      {analysis.waveform_analysis.qrs_duration_ms != null ? (
                        <>QRS Duration: {analysis.waveform_analysis.qrs_duration_ms.toFixed(1)} ms</>
                      ) : (
                        <>QRS Duration: not available (window ends at R)</>
                      )}
                      {analysis.waveform_analysis.qrs_fwhm_ms != null && (
                        <> · FWHM: {analysis.waveform_analysis.qrs_fwhm_ms.toFixed(1)} ms</>
                      )}
                      {analysis.waveform_analysis.area_asymmetry != null && (
                        <> · Asymmetry: {analysis.waveform_analysis.area_asymmetry.toFixed(2)}</>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* 6. Signal Quality & Model Reliability Guardrails Grid */}
              <div className="quality-reliability-grid">
                {/* Signal Quality Card */}
                <div className="sub-panel-card">
                  <h4 className="ch-section-heading" style={{ fontSize: 'var(--font-size-base)' }}>
                    <ShieldAlert size={16} /> Signal Quality & Artifacts
                  </h4>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 'var(--font-size-sm)' }}>Quality Metric (Q):</span>
                    <span
                      className="summary-pill"
                      style={{
                        backgroundColor:
                          analysis.waveform_analysis.quality.quality_score >= 0.70
                            ? 'var(--color-level-low-bg)'
                            : analysis.waveform_analysis.quality.quality_score >= 0.50
                            ? 'var(--color-level-moderate-bg)'
                            : 'var(--color-level-high-bg)',
                        color:
                          analysis.waveform_analysis.quality.quality_score >= 0.70
                            ? 'var(--color-level-low)'
                            : analysis.waveform_analysis.quality.quality_score >= 0.50
                            ? 'var(--color-level-moderate)'
                            : 'var(--color-level-high)',
                      }}
                    >
                      {analysis.waveform_analysis.quality.quality_score.toFixed(3)} / 1.000
                    </span>
                  </div>

                  {/* Quality Artifact Fractions */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--space-2)', fontSize: '11px', color: 'var(--color-text-muted)' }}>
                    <div>Flatline: {(analysis.waveform_analysis.quality.f_flat * 100).toFixed(1)}%</div>
                    <div>Clipping: {(analysis.waveform_analysis.quality.f_clip * 100).toFixed(1)}%</div>
                    <div>Noise: {(analysis.waveform_analysis.quality.f_noise * 100).toFixed(1)}%</div>
                  </div>

                  {analysis.waveform_analysis.quality.is_inconclusive && (
                    <div className="warning-alert-card" style={{ marginTop: 'var(--space-2)' }}>
                      <AlertTriangle className="warning-alert-icon" size={18} />
                      <div className="warning-alert-content">
                        <h5 className="warning-alert-title">Signal Quality Guardrail Triggered</h5>
                        <p className="warning-alert-text">
                          {analysis.waveform_analysis.quality.inconclusive_reason} Risk level is forced to INCONCLUSIVE.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Model Reliability & Minority Sensitivity Warning */}
                <div className="sub-panel-card">
                  <h4 className="ch-section-heading" style={{ fontSize: 'var(--font-size-base)' }}>
                    <Clock size={16} /> DS2 Benchmark Reliability
                  </h4>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--font-size-xs)' }}>
                    <span>Predicted Class '{analysis.predicted_class}' Precision:</span>
                    <strong>{(analysis.model_reliability.ds2_precision * 100).toFixed(1)}%</strong>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--font-size-xs)' }}>
                    <span>Predicted Class '{analysis.predicted_class}' Recall:</span>
                    <strong>{(analysis.model_reliability.ds2_recall * 100).toFixed(1)}%</strong>
                  </div>

                  {/* Low Recall Guardrail Warning */}
                  {analysis.model_reliability.low_recall_warning && (
                    <div className="warning-alert-card" style={{ marginTop: 'var(--space-2)' }}>
                      <AlertTriangle className="warning-alert-icon" size={18} />
                      <div className="warning-alert-content">
                        <h5 className="warning-alert-title">Low Minority-Class Sensitivity</h5>
                        <p className="warning-alert-text">
                          {analysis.model_reliability.low_recall_warning}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default CheckHeartbeatView;
