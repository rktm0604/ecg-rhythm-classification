import React, { useState, useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Cpu,
  Layers,
  RefreshCw,
} from 'lucide-react';
import {
  ModelComparisonItem,
  ModelComparisonListResponse,
  ModelDetailResponse,
} from '../types';
import './ModelComparisonView.css';

const CLASS_LABELS = ['N', 'S', 'V', 'F', 'Q'];

export const ModelComparisonView: React.FC = () => {
  const [comparisonItems, setComparisonItems] = useState<ModelComparisonItem[]>([]);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('Random Forest');
  const [selectedSplit, setSelectedSplit] = useState<'final_test' | 'validation'>('final_test');
  const [modelDetail, setModelDetail] = useState<ModelDetailResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState<boolean>(true);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{ trueIdx: number; predIdx: number } | null>(null);
  const [matrixMode, setMatrixMode] = useState<'counts' | 'normalized'>('counts');

  // Fetch comparison overview list
  const fetchOverview = async () => {
    setLoadingOverview(true);
    setError(null);
    try {
      const res = await fetch('/api/phase2/models');
      if (!res.ok) {
        throw new Error(`Failed to load model comparison list (HTTP ${res.status})`);
      }
      const data: ModelComparisonListResponse = await res.json();
      setComparisonItems(data.comparisons);
      setAvailableModels(data.models);
      if (data.models.length > 0 && !data.models.includes(selectedModel)) {
        setSelectedModel(data.models[0]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg);
    } finally {
      setLoadingOverview(false);
    }
  };

  // Fetch detailed metrics and confusion matrix for selected model
  const fetchDetail = async (modelName: string) => {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/phase2/models/${encodeURIComponent(modelName)}`);
      if (!res.ok) {
        throw new Error(`Failed to load details for ${modelName} (HTTP ${res.status})`);
      }
      const data: ModelDetailResponse = await res.json();
      setModelDetail(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg);
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  useEffect(() => {
    if (selectedModel) {
      fetchDetail(selectedModel);
    }
  }, [selectedModel]);

  // Aggregate dual-split comparison table rows
  const modelNames = availableModels.length > 0 ? availableModels : ['Random Forest', '1D-CNN', 'Majority baseline', 'RR-only Logistic Regression'];
  const aggregatedComparison = modelNames.map((name) => {
    const valRow = comparisonItems.find(
      (c) => c.model === name && c.split.toLowerCase().includes('validation')
    );
    const testRow = comparisonItems.find(
      (c) => c.model === name && c.split.toLowerCase().includes('test')
    );
    const valF1 = valRow ? valRow.macro_f1 : 0.0;
    const testF1 = testRow ? testRow.macro_f1 : 0.0;
    const deltaF1 = testRow && valRow ? testF1 - valF1 : 0.0;

    return {
      name,
      valF1,
      valAcc: valRow ? valRow.accuracy : 0.0,
      testF1,
      testAcc: testRow ? testRow.accuracy : 0.0,
      deltaF1,
      isPrimary: name === 'Random Forest' || name === '1D-CNN',
    };
  });

  const activeMetrics = modelDetail
    ? selectedSplit === 'final_test'
      ? modelDetail.final_test
      : modelDetail.validation
    : null;

  const confusionMatrix = activeMetrics ? activeMetrics.confusion : null;

  return (
    <div className="model-comparison-view">
      {/* Header */}
      <div className="mc-header">
        <div className="mc-title-row">
          <h2 className="mc-title">Model Comparison</h2>
          <span className="phase-pill">DS1 Validation vs DS2 Test</span>
        </div>
        <p className="mc-subtitle">
          Side-by-side performance of Random Forest vs 1D-CNN against Majority and RR-only baselines.
          Model selection frozen on DS1 validation; DS2 held-out test evaluated only once.
        </p>
      </div>

      {error && (
        <div className="warning-alert-card" style={{ borderLeftColor: 'var(--color-error)' }}>
          <AlertTriangle className="warning-alert-icon" style={{ color: 'var(--color-error)' }} size={24} />
          <div className="warning-alert-content">
            <h4 className="warning-alert-title" style={{ color: 'var(--color-error)' }}>Error Loading Model Data</h4>
            <p className="warning-alert-text">{error}</p>
            <button className="retry-btn" style={{ marginTop: 8 }} onClick={fetchOverview}>
              <RefreshCw size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
              Retry
            </button>
          </div>
        </div>
      )}

      {/* 1. Dual-Split Comparison Overview Table */}
      <div className="comparison-table-card">
        <div className="section-card-header">
          <h3 className="card-heading">Model Generalization Overview</h3>
          <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
            Validation (11,731 beats) · Final Test (45,673 beats)
          </span>
        </div>

        {loadingOverview ? (
          <div className="loading-state" style={{ padding: 'var(--space-4)' }}>
            <Activity className="animate-spin" size={24} style={{ color: 'var(--color-primary)' }} />
            <p>Loading model comparison data...</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="mc-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>DS1 Val Macro-F1</th>
                  <th>DS1 Val Accuracy</th>
                  <th>DS2 Test Macro-F1</th>
                  <th>DS2 Test Accuracy</th>
                  <th>Generalization Δ</th>
                </tr>
              </thead>
              <tbody>
                {aggregatedComparison.map((m) => (
                  <tr key={m.name}>
                    <td>
                      <div className="model-name-cell">
                        {m.name === 'Random Forest' && (
                          <BrainCircuit size={16} style={{ color: 'var(--color-primary)' }} />
                        )}
                        {m.name === '1D-CNN' && <Cpu size={16} style={{ color: 'var(--color-secondary)' }} />}
                        {m.name !== 'Random Forest' && m.name !== '1D-CNN' && (
                          <Layers size={16} style={{ color: 'var(--color-text-muted)' }} />
                        )}
                        <span>{m.name}</span>
                        <span className={`model-tag ${m.isPrimary ? 'model-tag-primary' : 'model-tag-baseline'}`}>
                          {m.isPrimary ? 'Primary' : 'Baseline'}
                        </span>
                      </div>
                    </td>
                    <td className="tabular-nums">
                      <strong>{m.valF1.toFixed(4)}</strong>
                    </td>
                    <td className="tabular-nums">{(m.valAcc * 100).toFixed(2)}%</td>
                    <td className="tabular-nums">
                      <strong>{m.testF1.toFixed(4)}</strong>
                    </td>
                    <td className="tabular-nums">
                      {(m.testAcc * 100).toFixed(2)}%
                      {m.name === 'Random Forest' && (
                        <span
                          style={{ marginLeft: 6, fontSize: '0.7rem', color: '#9C5F00' }}
                          title="0.00 recall on F and Q"
                        >
                          ⚠️ F/Q missed
                        </span>
                      )}
                    </td>
                    <td className="tabular-nums">
                      <span
                        className={`delta-pill ${
                          m.deltaF1 < -0.05 ? 'delta-drop' : m.deltaF1 < 0 ? 'delta-neutral' : 'delta-neutral'
                        }`}
                      >
                        {m.deltaF1 > 0 ? `+${m.deltaF1.toFixed(4)}` : m.deltaF1.toFixed(4)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>


      {/* 2. Interactive Detail Section */}
      <div className="detail-section">
        {/* Controls Bar: Model Tabs and Split Switcher */}
        <div className="detail-controls-bar">
          <div className="model-tabs-group" role="tablist" aria-label="Select model">
            {modelNames.map((name) => (
              <button
                key={name}
                role="tab"
                aria-selected={selectedModel === name}
                className={`model-tab-btn ${selectedModel === name ? 'active' : ''}`}
                onClick={() => setSelectedModel(name)}
              >
                {name}
              </button>
            ))}
          </div>

          <div className="split-toggle-group">
            <button
              className={`split-btn ${selectedSplit === 'final_test' ? 'active' : ''}`}
              onClick={() => setSelectedSplit('final_test')}
            >
              DS2 Final Test (Held-Out)
            </button>
            <button
              className={`split-btn ${selectedSplit === 'validation' ? 'active' : ''}`}
              onClick={() => setSelectedSplit('validation')}
            >
              DS1 Validation
            </button>
          </div>
        </div>

        {/* Detail Grid: 5-Class Report Table + 5x5 Confusion Matrix */}
        <div className="detail-grid">
          {/* Detailed 5-Class Performance Table */}
          <div className="detail-card">
            <div className="section-card-header">
              <h3 className="card-heading">
                5-Class Performance: {selectedModel}
              </h3>
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                {selectedSplit === 'final_test' ? 'DS2 Test Split' : 'DS1 Validation Split'}
              </span>
            </div>

            {loadingDetail ? (
              <div className="loading-state" style={{ padding: 'var(--space-5)' }}>
                <Activity className="animate-spin" size={24} style={{ color: 'var(--color-primary)' }} />
                <p>Loading {selectedModel} metrics...</p>
              </div>
            ) : activeMetrics ? (
              <>
                <div className="table-responsive">
                  <table className="mc-table">
                    <thead>
                      <tr>
                        <th>Class</th>
                        <th>Precision</th>
                        <th>Recall</th>
                        <th>F1-Score</th>
                        <th>Support</th>
                      </tr>
                    </thead>
                    <tbody>
                      {CLASS_LABELS.map((cls) => {
                        const rep = activeMetrics.report[cls] || {
                          precision: 0.0,
                          recall: 0.0,
                          'f1-score': 0.0,
                          support: 0,
                        };
                        const isZeroRecall = rep.recall < 0.05 && rep.support > 0;
                        return (
                          <tr key={cls}>
                            <td>
                              <span className={`class-pill class-pill-${cls.toLowerCase()}`}>
                                {cls}
                              </span>
                            </td>
                            <td className="tabular-nums">{rep.precision.toFixed(4)}</td>
                            <td className="tabular-nums">
                              {rep.recall.toFixed(4)}
                              {isZeroRecall && (
                                <span
                                  style={{
                                    marginLeft: 6,
                                    fontSize: '0.68rem',
                                    padding: '2px 4px',
                                    borderRadius: 3,
                                    backgroundColor: 'var(--color-warning-bg)',
                                    color: '#7A4B00',
                                    fontWeight: 700,
                                  }}
                                >
                                  ⚠️ Low
                                </span>
                              )}
                            </td>
                            <td className="tabular-nums">
                              <strong>{rep['f1-score'].toFixed(4)}</strong>
                            </td>
                            <td className="tabular-nums">{rep.support.toLocaleString()}</td>
                          </tr>
                        );
                      })}
                      {/* Macro Average Row */}
                      {activeMetrics.report['macro avg'] && (
                        <tr style={{ backgroundColor: 'var(--color-surface-alt)', fontWeight: 600 }}>
                          <td>Macro Avg</td>
                          <td className="tabular-nums">
                            {activeMetrics.report['macro avg'].precision.toFixed(4)}
                          </td>
                          <td className="tabular-nums">
                            {activeMetrics.report['macro avg'].recall.toFixed(4)}
                          </td>
                          <td className="tabular-nums">
                            <strong>{activeMetrics.report['macro avg']['f1-score'].toFixed(4)}</strong>
                          </td>
                          <td className="tabular-nums">
                            {activeMetrics.report['macro avg'].support.toLocaleString()}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="minority-warning-callout">
                  <strong>Evaluation Note:</strong> In {selectedSplit === 'final_test' ? 'DS2 final test' : 'DS1 validation'},
                  {selectedModel === 'Random Forest' && (
                    <span>
                      {' '}Random Forest achieved 0.00 recall for both F and Q beats, resulting in a Macro-F1 of 0.3860 despite 94.44% accuracy.
                    </span>
                  )}
                  {selectedModel === '1D-CNN' && (
                    <span>
                      {' '}1D-CNN achieved 0.00 recall for Q and 0.04 recall for F, reaching Macro-F1 of 0.2855 with 73.35% accuracy.
                    </span>
                  )}
                  {selectedModel !== 'Random Forest' && selectedModel !== '1D-CNN' && (
                    <span>
                      {' '}Baseline reference model demonstrates performance lower bound.
                    </span>
                  )}
                </div>
              </>
            ) : null}
          </div>

          {/* Interactive 5x5 Confusion Matrix */}
          <div className="detail-card">
            <div className="section-card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                <h3 className="card-heading">Confusion Matrix</h3>
                <div className="matrix-mode-toggle" role="group" aria-label="Matrix display mode">
                  <button
                    type="button"
                    className={`matrix-toggle-btn ${matrixMode === 'counts' ? 'active' : ''}`}
                    onClick={() => setMatrixMode('counts')}
                  >
                    Raw Counts
                  </button>
                  <button
                    type="button"
                    className={`matrix-toggle-btn ${matrixMode === 'normalized' ? 'active' : ''}`}
                    onClick={() => setMatrixMode('normalized')}
                  >
                    Row-Normalized Recall (%)
                  </button>
                </div>
              </div>
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                Axes: True class (rows) vs Predicted class (cols)
              </span>
            </div>

            {loadingDetail ? (
              <div className="loading-state" style={{ padding: 'var(--space-5)' }}>
                <Activity className="animate-spin" size={24} style={{ color: 'var(--color-primary)' }} />
                <p>Loading confusion matrix...</p>
              </div>
            ) : confusionMatrix ? (
              <div className="matrix-container">
                {/* Horizontal Axis Label: Predicted class */}
                <div className="matrix-axis-predicted">
                  Predicted class
                </div>

                <div className="matrix-wrapper-with-y-axis">
                  {/* Vertical Axis Label: True class */}
                  <div className="matrix-axis-true">
                    True class
                  </div>

                  {/* 5x5 Grid */}
                  <div className="confusion-grid">
                    {/* Top-left empty cell */}
                    <div className="matrix-header-cell"></div>

                    {/* Column Headers: Predicted Class N, S, V, F, Q */}
                    {CLASS_LABELS.map((col) => (
                      <div key={`col-${col}`} className="matrix-header-cell">
                        {col}
                      </div>
                    ))}

                    {/* Matrix Rows: True Class N, S, V, F, Q */}
                    {CLASS_LABELS.map((trueCls, rIdx) => {
                      const rowVals = confusionMatrix[rIdx] || [0, 0, 0, 0, 0];
                      const rowTotal = rowVals.reduce((a, b) => a + b, 0);

                      return (
                        <React.Fragment key={`row-${trueCls}`}>
                          {/* Row Header: True Class */}
                          <div className="matrix-header-cell" style={{ textAlign: 'right', paddingRight: 6 }}>
                            {trueCls}
                          </div>

                          {/* 5 Cells in this row */}
                          {CLASS_LABELS.map((predCls, cIdx) => {
                            const val = rowVals[cIdx] || 0;
                            const isDiagonal = rIdx === cIdx;
                            const pct = rowTotal > 0 ? (val / rowTotal) * 100 : 0;

                            // Heatmap background color calculation
                            let bgColor = '#FFFBF0';
                            let textColor = '#2B2118';

                            if (val > 0) {
                              if (isDiagonal) {
                                // Green / Teal diagonal correct
                                const intensity = Math.min(0.85, 0.15 + (pct / 100) * 0.7);
                                bgColor = `rgba(31, 95, 91, ${intensity})`;
                                textColor = intensity > 0.45 ? '#FFF' : '#2B2118';
                              } else {
                                // Amber / Rust off-diagonal error
                                const errIntensity = Math.min(0.75, 0.12 + Math.log10(val + 1) * 0.18);
                                bgColor = `rgba(181, 83, 47, ${errIntensity})`;
                                textColor = errIntensity > 0.45 ? '#FFF' : '#2B2118';
                              }
                            }

                            return (
                              <div
                                key={`cell-${rIdx}-${cIdx}`}
                                className={`matrix-cell ${isDiagonal ? 'matrix-cell-diagonal' : ''}`}
                                style={{ backgroundColor: bgColor, color: textColor }}
                                onMouseEnter={() => setHoveredCell({ trueIdx: rIdx, predIdx: cIdx })}
                                onMouseLeave={() => setHoveredCell(null)}
                                tabIndex={0}
                                aria-label={`True ${trueCls}, Predicted ${predCls}: ${val} beats (${pct.toFixed(1)}%)`}
                                title={`True: ${trueCls}, Predicted: ${predCls}\nCount: ${val.toLocaleString()} beats\nRow Recall: ${pct.toFixed(2)}%`}
                              >
                                {matrixMode === 'counts' ? (
                                  <>
                                    <span className="matrix-cell-val tabular-nums">
                                      {val > 9999 ? `${(val / 1000).toFixed(1)}k` : val}
                                    </span>
                                    <span className="matrix-cell-pct tabular-nums">
                                      {pct.toFixed(0)}%
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span className="matrix-cell-val tabular-nums">
                                      {pct.toFixed(1)}%
                                    </span>
                                    <span className="matrix-cell-pct tabular-nums">
                                      n={val > 9999 ? `${(val / 1000).toFixed(1)}k` : val}
                                    </span>
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>

                {/* Interactive Inspection Tooltip / Status below Matrix */}
                <div className="cell-tooltip" aria-live="polite">
                  {hoveredCell ? (
                    (() => {
                      const tCls = CLASS_LABELS[hoveredCell.trueIdx];
                      const pCls = CLASS_LABELS[hoveredCell.predIdx];
                      const cnt = confusionMatrix[hoveredCell.trueIdx][hoveredCell.predIdx];
                      const rTot = confusionMatrix[hoveredCell.trueIdx].reduce((a, b) => a + b, 0);
                      const rPct = rTot > 0 ? ((cnt / rTot) * 100).toFixed(2) : '0.00';
                      const isCorrect = hoveredCell.trueIdx === hoveredCell.predIdx;

                      return (
                        <span>
                          <strong>True: {tCls}</strong> → <strong>Predicted: {pCls}</strong>: {cnt.toLocaleString()} beats{' '}
                          ({rPct}% of True {tCls} beats) {isCorrect ? '✅ Correct' : '❌ Misclassification'}
                        </span>
                      );
                    })()
                  ) : (
                    <span style={{ color: 'var(--color-text-muted)' }}>
                      Hover over any matrix cell to inspect true vs predicted counts and row percentages.
                    </span>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModelComparisonView;
