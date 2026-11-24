import React, { useState, useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

import { Phase4ComparisonData } from '../types';
import './OfflineVsCausalView.css';

const CLASS_DESCRIPTIONS: Record<string, string> = {
  N: 'Normal & Bundle Branch Blocks',
  S: 'Supraventricular Ectopic',
  V: 'Ventricular Ectopic',
  F: 'Fusion of Ventricular & Normal',
  Q: 'Paced or Unclassifiable',
};

const CLASS_LABELS = ['N', 'S', 'V', 'F', 'Q'];

export const OfflineVsCausalView: React.FC = () => {
  const [data, setData] = useState<Phase4ComparisonData | null>(null);
  const [selectedModel, setSelectedModel] = useState<string>('Random Forest');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchComparison = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/phase4/comparison');
      if (!res.ok) {
        throw new Error(`Failed to load Phase 4 comparison data (HTTP ${res.status})`);
      }
      const json: Phase4ComparisonData = await res.json();
      setData(json);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComparison();
  }, []);

  const formatDelta = (delta: number) => {
    const sign = delta > 0 ? '+' : '';
    return `${sign}${(delta * 100).toFixed(2)}%`;
  };

  const getDeltaClass = (delta: number) => {
    if (Math.abs(delta) < 0.0005) return 'delta-zero-text';
    return delta > 0 ? 'delta-positive-text' : 'delta-negative-text';
  };

  const rfComp = data?.comparison?.['Random Forest'];
  const cnnComp = data?.comparison?.['1D-CNN'];
  const rrComp = data?.comparison?.['RR-only Logistic Regression'];

  return (
    <div className="offline-causal-view">
      {/* Header */}
      <div className="oc-header">
        <div className="oc-title-row">
          <h2 className="oc-title">Offline vs Causal</h2>
          <span className="phase-pill">Phase 2 Delayed vs Phase 4 Causal-at-R</span>
        </div>
        <p className="oc-subtitle">
          Comparing the primary delayed engineering paradigm (Phase 2: R-90..R+109 with future RR)
          against real-time causality (Phase 4: R-199..R with past RR only).
        </p>
      </div>

      {loading && (
        <div className="loading-state">
          <Activity className="animate-spin" size={32} style={{ color: 'var(--color-primary)' }} />
          <p>Loading Phase 4 causal comparison artifacts...</p>
        </div>
      )}

      {error && (
        <div className="warning-alert-card" style={{ borderLeftColor: 'var(--color-error)' }}>
          <AlertTriangle className="warning-alert-icon" style={{ color: 'var(--color-error)' }} size={24} />
          <div className="warning-alert-content">
            <h4 className="warning-alert-title" style={{ color: 'var(--color-error)' }}>
              Phase 4 Artifact Unavailable
            </h4>
            <p className="warning-alert-text">
              {error}. Phase 4 comparison artifacts may be missing or corrupt in <code>artifacts/phase4_causal/</code>.
              Other review dashboard views remain fully operational.
            </p>
            <button className="retry-btn" style={{ marginTop: 8 }} onClick={fetchComparison}>
              <RefreshCw size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
              Retry
            </button>
          </div>
        </div>
      )}

      {!loading && !error && data && (
        <>
          {/* Distinct Beat Sets Warning Banner */}
          <div className="warning-alert-card" role="region" aria-label="Distinct beat sets warning">
            <AlertTriangle className="warning-alert-icon" size={24} />
            <div className="warning-alert-content">
              <h4 className="warning-alert-title">Domain Notice: Distinct Sample Populations (Descriptive Comparison Only)</h4>
              <p className="warning-alert-text">
                Because window boundaries differ relative to MIT-BIH record start and end boundaries,
                <strong> Phase 2 contains 45,673 test beats</strong> while <strong>Phase 4 contains 45,693 test beats</strong> ({' '}
                <span className="tabular-nums">+20 beats</span>: +19 N, +1 S).
                Differences reported below are <strong>descriptive engineering comparisons</strong> between two distinct operational
                timelines, not a strictly paired statistical trial on identical sample instances.
              </p>
            </div>
          </div>

          {/* Timeline & Window Diagram Card */}
          <div className="timeline-card">
            <div className="section-card-header">
              <h3 className="card-heading">Window Alignment & Feature Timing</h3>
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                fs = 360 Hz · Window Length: 200 Samples (555.6 ms)
              </span>
            </div>

            <div className="timeline-diagram-grid">
              {/* Phase 2 Box */}
              <div className="timeline-box">
                <div className="timeline-box-title">
                  <span>Phase 2: Offline / Delayed</span>
                  <span className="model-tag model-tag-primary">Delayed Classification</span>
                </div>

                <div className="window-visual">
                  <div className="window-span window-span-phase2">
                    <span>R - 90 (250 ms)</span>
                    <span style={{ margin: '0 8px' }}>· R ·</span>
                    <span>R + 109 (303 ms)</span>
                  </div>
                  <div className="r-peak-indicator r-peak-indicator-p2" title="Annotated R-peak (Index 90)" />
                </div>

                <div className="timeline-specs-list">
                  <div className="timeline-spec-item">
                    <span>Window interval:</span>
                    <strong>R - 90 .. R + 109 samples</strong>
                  </div>
                  <div className="timeline-spec-item">
                    <span>Classification latency:</span>
                    <strong>302.8 ms delay after R-peak</strong>
                  </div>
                  <div className="timeline-spec-item">
                    <span>Waveform content:</span>
                    <span>QRS complex + ST segment + T-wave</span>
                  </div>
                  <div className="timeline-spec-item">
                    <span>RR feature context:</span>
                    <strong>Past AND Future RR (rr_prev, rr_next, local ratios)</strong>
                  </div>
                  <div className="timeline-spec-item">
                    <span>DS2 Test Beat Count:</span>
                    <strong className="tabular-nums">45,673 beats</strong>
                  </div>
                </div>
              </div>

              {/* Phase 4 Box */}
              <div className="timeline-box">
                <div className="timeline-box-title">
                  <span>Phase 4: Causal-at-R</span>
                  <span className="model-tag model-tag-primary" style={{ backgroundColor: '#FDF1D6', color: '#9C5F00', borderColor: '#E2A03F' }}>
                    Real-Time Trigger
                  </span>
                </div>

                <div className="window-visual">
                  <div className="window-span window-span-phase4">
                    <span>R - 199 (553 ms)</span>
                    <ArrowRight size={14} style={{ margin: '0 6px' }} />
                    <span style={{ fontWeight: 700 }}>R (End of Window)</span>
                  </div>
                  <div className="r-peak-indicator r-peak-indicator-p4" title="Annotated R-peak (Index 199)" />
                </div>

                <div className="timeline-specs-list">
                  <div className="timeline-spec-item">
                    <span>Window interval:</span>
                    <strong>R - 199 .. R samples</strong>
                  </div>
                  <div className="timeline-spec-item">
                    <span>Classification latency:</span>
                    <strong>0.0 ms delay (Immediate at R)</strong>
                  </div>
                  <div className="timeline-spec-item">
                    <span>Waveform content:</span>
                    <span>Prior baseline + PR interval + Upstroke to R</span>
                  </div>
                  <div className="timeline-spec-item">
                    <span>RR feature context:</span>
                    <strong>Past RR only (rr_prev, local ratio; NO future RR)</strong>
                  </div>
                  <div className="timeline-spec-item">
                    <span>DS2 Test Beat Count:</span>
                    <strong className="tabular-nums">45,693 beats (+20 beats)</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Delta Summary Cards Grid */}
          <div className="delta-grid">
            {/* Card 1: Random Forest Delta */}
            <div className="delta-card">
              <div className="delta-card-header">
                <span className="delta-card-title">Random Forest</span>
                {rfComp && (
                  <span
                    className={`delta-badge ${
                      rfComp.macro_f1_difference_causal_minus_offline >= 0
                        ? 'delta-positive'
                        : 'delta-negative'
                    }`}
                  >
                    {rfComp.macro_f1_difference_causal_minus_offline >= 0 ? (
                      <TrendingUp size={14} />
                    ) : (
                      <TrendingDown size={14} />
                    )}
                    {formatDelta(rfComp.macro_f1_difference_causal_minus_offline)}
                  </span>
                )}
              </div>
              <div className="delta-metric-comparison">
                <div className="delta-f1-val tabular-nums">
                  {rfComp?.phase4_causal_macro_f1.toFixed(4)}
                </div>
                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                  Phase 4 Macro-F1 (Phase 2: {rfComp?.phase2_offline_macro_f1.toFixed(4)})
                </div>
              </div>
              <div className="delta-submetrics">
                <span>Accuracy: {(rfComp?.phase4_causal_accuracy ? rfComp.phase4_causal_accuracy * 100 : 0).toFixed(2)}%</span>
                <span className={getDeltaClass(rfComp?.accuracy_difference_causal_minus_offline || 0)}>
                  {formatDelta(rfComp?.accuracy_difference_causal_minus_offline || 0)}
                </span>
              </div>
            </div>

            {/* Card 2: 1D-CNN Delta */}
            <div className="delta-card">
              <div className="delta-card-header">
                <span className="delta-card-title">1D-CNN</span>
                {cnnComp && (
                  <span
                    className={`delta-badge ${
                      cnnComp.macro_f1_difference_causal_minus_offline >= 0
                        ? 'delta-positive'
                        : 'delta-negative'
                    }`}
                  >
                    {cnnComp.macro_f1_difference_causal_minus_offline >= 0 ? (
                      <TrendingUp size={14} />
                    ) : (
                      <TrendingDown size={14} />
                    )}
                    {formatDelta(cnnComp.macro_f1_difference_causal_minus_offline)}
                  </span>
                )}
              </div>
              <div className="delta-metric-comparison">
                <div className="delta-f1-val tabular-nums">
                  {cnnComp?.phase4_causal_macro_f1.toFixed(4)}
                </div>
                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                  Phase 4 Macro-F1 (Phase 2: {cnnComp?.phase2_offline_macro_f1.toFixed(4)})
                </div>
              </div>
              <div className="delta-submetrics">
                <span>Accuracy: {(cnnComp?.phase4_causal_accuracy ? cnnComp.phase4_causal_accuracy * 100 : 0).toFixed(2)}%</span>
                <span className={getDeltaClass(cnnComp?.accuracy_difference_causal_minus_offline || 0)}>
                  {formatDelta(cnnComp?.accuracy_difference_causal_minus_offline || 0)}
                </span>
              </div>
            </div>

            {/* Card 3: RR-only Baseline Collapse */}
            <div className="delta-card">
              <div className="delta-card-header">
                <span className="delta-card-title">RR-only Logistic Reg</span>
                {rrComp && (
                  <span className="delta-badge delta-negative">
                    <TrendingDown size={14} />
                    {formatDelta(rrComp.macro_f1_difference_causal_minus_offline)}
                  </span>
                )}
              </div>
              <div className="delta-metric-comparison">
                <div className="delta-f1-val tabular-nums">
                  {rrComp?.phase4_causal_macro_f1.toFixed(4)}
                </div>
                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                  Phase 4 Macro-F1 (Phase 2: {rrComp?.phase2_offline_macro_f1.toFixed(4)})
                </div>
              </div>
              <div className="delta-submetrics">
                <span>Accuracy: {(rrComp?.phase4_causal_accuracy ? rrComp.phase4_causal_accuracy * 100 : 0).toFixed(2)}%</span>
                <span className={getDeltaClass(rrComp?.accuracy_difference_causal_minus_offline || 0)}>
                  {formatDelta(rrComp?.accuracy_difference_causal_minus_offline || 0)}
                </span>
              </div>
            </div>

            {/* Card 4: Population Difference */}
            <div className="delta-card">
              <div className="delta-card-header">
                <span className="delta-card-title">Population Δ (DS2)</span>
                <span className="delta-badge delta-neutral">+20 beats</span>
              </div>
              <div className="delta-metric-comparison">
                <div className="delta-f1-val tabular-nums">
                  45,693
                </div>
                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                  Phase 4 Beats (Phase 2: 45,673)
                </div>
              </div>
              <div className="delta-submetrics">
                <span>Shift breakdown</span>
                <span>+19 N · +1 S</span>
              </div>
            </div>
          </div>

          {/* Per-Class Comparative Performance Table */}
          <div className="per-class-card">
            <div className="section-card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                <h3 className="card-heading">Per-Class Detailed Comparison</h3>
                <div className="model-toggle-pills" role="tablist">
                  {['Random Forest', '1D-CNN', 'RR-only Logistic Regression', 'Majority baseline'].map((m) => (
                    <button
                      key={m}
                      role="tab"
                      aria-selected={selectedModel === m}
                      className={`model-pill-btn ${selectedModel === m ? 'active' : ''}`}
                      onClick={() => setSelectedModel(m)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                Deltas: Phase 4 Causal minus Phase 2 Offline
              </span>
            </div>

            {data.comparison[selectedModel] && (
              <div className="table-responsive">
                <table className="mc-table">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Phase 2 Support</th>
                      <th>Phase 4 Support</th>
                      <th>Phase 2 F1</th>
                      <th>Phase 4 F1</th>
                      <th>Δ F1</th>
                      <th>Phase 2 Recall</th>
                      <th>Phase 4 Recall</th>
                      <th>Δ Recall</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CLASS_LABELS.map((c) => {
                      const row = data.comparison[selectedModel].per_class[c];
                      if (!row) return null;
                      return (
                        <tr key={c}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span className={`class-pill class-pill-${c.toLowerCase()}`}>{c}</span>
                              <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                                {CLASS_DESCRIPTIONS[c]}
                              </span>
                            </div>
                          </td>
                          <td className="tabular-nums">{row.support_phase2.toLocaleString()}</td>
                          <td className="tabular-nums">
                            {row.support_phase4.toLocaleString()}
                            {row.support_phase4 !== row.support_phase2 && (
                              <span style={{ color: 'var(--color-secondary)', fontSize: '0.7rem', marginLeft: 4 }}>
                                (+{row.support_phase4 - row.support_phase2})
                              </span>
                            )}
                          </td>
                          <td className="tabular-nums">{row.phase2_f1.toFixed(4)}</td>
                          <td className="tabular-nums">{row.phase4_f1.toFixed(4)}</td>
                          <td className={`tabular-nums ${getDeltaClass(row.f1_difference)}`}>
                            {row.f1_difference > 0 ? `+${row.f1_difference.toFixed(4)}` : row.f1_difference.toFixed(4)}
                          </td>
                          <td className="tabular-nums">{row.phase2_recall.toFixed(4)}</td>
                          <td className="tabular-nums">{row.phase4_recall.toFixed(4)}</td>
                          <td className={`tabular-nums ${getDeltaClass(row.recall_difference)}`}>
                            {row.recall_difference > 0 ? `+${row.recall_difference.toFixed(4)}` : row.recall_difference.toFixed(4)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="metric-note">
              <strong>Key Finding:</strong> For 1D-CNN, causal window alignment (R-199..R) improved S-class recall from 0.054 to 0.422 (+36.8%),
              raising Macro-F1 from 0.2855 to 0.3460 (+6.05%). Conversely, RR-only logistic regression suffered severe degradation (Macro-F1 0.2588 → 0.1638)
              because causal-at-R lacks the subsequent compensatory pause.
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default OfflineVsCausalView;
