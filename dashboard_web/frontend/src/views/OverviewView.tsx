import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Cpu,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { Phase2SummaryData } from '../types';
import './OverviewView.css';

const CLASS_DESCRIPTIONS: Record<string, string> = {
  N: 'Normal & Bundle Branch Blocks',
  S: 'Supraventricular Ectopic (APC, Nodal)',
  V: 'Ventricular Ectopic (PVC)',
  F: 'Fusion of Ventricular & Normal',
  Q: 'Paced or Unclassifiable',
};

export const OverviewView: React.FC = () => {
  const [data, setData] = useState<Phase2SummaryData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [useLogScale, setUseLogScale] = useState<boolean>(true);

  const fetchSummary = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/phase2/summary');
      if (!res.ok) {
        throw new Error(`Failed to load summary (HTTP ${res.status})`);
      }
      const json: Phase2SummaryData = await res.json();
      setData(json);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error occurred';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  const rfMetrics = data?.models?.['Random Forest'] || { macro_f1: 0.386, accuracy: 0.9444 };
  const cnnMetrics = data?.models?.['1D-CNN'] || { macro_f1: 0.2855, accuracy: 0.7335 };

  // Prepare chart data for the 5 AAMI classes in canonical order: N, S, V, F, Q
  const classes = ['N', 'S', 'V', 'F', 'Q'];
  const chartData = classes.map((cls) => {
    const fitVal = data?.class_counts?.fit?.[cls] || 0;
    const valVal = data?.class_counts?.validation?.[cls] || 0;
    const testVal = data?.class_counts?.test?.[cls] || 0;
    return {
      name: cls,
      label: `${cls} (${CLASS_DESCRIPTIONS[cls]})`,
      fit: fitVal,
      validation: valVal,
      test: testVal,
      // For log scale visualization (log10(x + 1))
      fitLog: fitVal > 0 ? Math.round(Math.log10(fitVal) * 100) / 100 : 0,
      validationLog: valVal > 0 ? Math.round(Math.log10(valVal) * 100) / 100 : 0,
      testLog: testVal > 0 ? Math.round(Math.log10(testVal) * 100) / 100 : 0,
    };
  });

  return (
    <div className="overview-view">

      {/* Header always rendered */}
      <div className="overview-header">
        <div className="overview-title-row">
          <h2 className="overview-title">Overview</h2>
          <span className="phase-pill">Phase 2: Offline / Delayed</span>
        </div>
        <p className="overview-subtitle">
          Evaluation of Random Forest vs 1D-CNN on MIT-BIH Arrhythmia Database across{' '}
          <strong>{data?.total_test_beats ? data.total_test_beats.toLocaleString() : '45,673'}</strong> held-out test beats (DS2).
        </p>
      </div>

      {loading && (
        <div className="loading-state">
          <Activity className="animate-spin" size={32} style={{ color: 'var(--color-primary)' }} />
          <p>Loading Phase 2 experiment summary...</p>
        </div>
      )}

      {error && !loading && (
        <div className="error-state">
          <AlertTriangle size={36} style={{ color: 'var(--color-error)' }} />
          <h3>Error Loading Phase 2 Artifacts</h3>
          <p>{error}</p>
          <button className="retry-btn" onClick={fetchSummary}>
            <RefreshCw size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            Retry
          </button>
        </div>
      )}

      {!loading && !error && data && (
        <>
          {/* Metric Cards Grid */}
          <div className="metric-grid">
            {/* Card 1: DS2 Test Beats */}
            <div className="metric-card">
              <div className="metric-card-header">
                <span className="metric-card-title">Held-Out Test Set (DS2)</span>
                <Activity className="metric-card-icon" size={18} />
              </div>
              <div className="metric-card-body">
                <div className="metric-card-primary-val tabular-nums">
                  {data.total_test_beats.toLocaleString()}
                </div>
                <div className="metric-card-subvalues">
                  <span><strong>{data.split_records_count.test_records}</strong> records</span>
                  <span>·</span>
                  <span><strong>88.2%</strong> N majority</span>
                </div>
                <div className="metric-note">
                  DS1 Validation: {data.total_validation_beats.toLocaleString()} beats ({data.split_records_count.validation_records} records).
                </div>
              </div>
            </div>

            {/* Card 2: Random Forest */}
            <div className="metric-card">
              <div className="metric-card-header">
                <span className="metric-card-title">Random Forest (Phase 2)</span>
                <BrainCircuit className="metric-card-icon" size={18} />
              </div>
              <div className="metric-card-body">
                <div className="metric-card-primary-val tabular-nums">
                  {(rfMetrics.macro_f1).toFixed(4)}
                </div>
                <div className="metric-card-subvalues">
                  <span>Macro-F1</span>
                  <span>·</span>
                  <span>Accuracy: <span className="metric-highlight">{(rfMetrics.accuracy * 100).toFixed(2)}%</span></span>
                </div>
                {/* Mandatory minority class warning adjacent to accuracy */}
                <div className="minority-badge-warning">
                  ⚠️ Missed all 387 F (0.00 recall) & all 7 Q (0.00 recall). 94.44% accuracy is dominated by N.
                </div>
              </div>
            </div>

            {/* Card 3: 1D-CNN */}
            <div className="metric-card">
              <div className="metric-card-header">
                <span className="metric-card-title">1D-CNN (Phase 2)</span>
                <Cpu className="metric-card-icon" size={18} />
              </div>
              <div className="metric-card-body">
                <div className="metric-card-primary-val tabular-nums">
                  {(cnnMetrics.macro_f1).toFixed(4)}
                </div>
                <div className="metric-card-subvalues">
                  <span>Macro-F1</span>
                  <span>·</span>
                  <span>Accuracy: <span className="metric-highlight">{(cnnMetrics.accuracy * 100).toFixed(2)}%</span></span>
                </div>
                <div className="metric-note">
                  Missed all 7 Q beats (0.00 recall); detected 16/387 F beats (0.04 recall).
                </div>
              </div>
            </div>

            {/* Card 4: Protocol Splits */}
            <div className="metric-card">
              <div className="metric-card-header">
                <span className="metric-card-title">Record Partitioning</span>
                <Layers className="metric-card-icon" size={18} />
              </div>
              <div className="metric-card-body">
                <div className="metric-card-primary-val tabular-nums">
                  43 Records
                </div>
                <div className="metric-card-subvalues">
                  <span>18 Fit</span>
                  <span>·</span>
                  <span>5 Val</span>
                  <span>·</span>
                  <span>20 Test</span>
                </div>
                <div className="metric-note">
                  Excludes 4 paced records (102, 104, 107, 217) and corrupted 204.
                </div>
              </div>
            </div>
          </div>

          {/* Prominent Minority Warning Banner */}
          <div className="warning-alert-card" role="region" aria-label="Minority class warning">
            <AlertTriangle className="warning-alert-icon" size={24} />
            <div className="warning-alert-content">
              <h4 className="warning-alert-title">Critical Observation: Severe Class Imbalance in DS2</h4>
              <p className="warning-alert-text">
                Majority class <strong>N</strong> accounts for <strong>40,300 beats (88.24%)</strong> of the test set, while minority classes
                <strong> F (387 beats, 0.85%)</strong> and <strong>Q (7 beats, 0.015%)</strong> are virtually unrepresented.
                Consequently, <strong>both models missed all 7 Q beats (0.00 recall)</strong>, and Random Forest additionally
                <strong> missed all 387 F beats (0.00 recall)</strong>. Overall accuracy (RF 94.44%) is heavily skewed by class N
                and must always be viewed alongside Macro-F1 (0.3860).
              </p>
            </div>
          </div>

          {/* Charts and Splits Section */}
          <div className="overview-section-grid">
            {/* Class Distributions Chart */}
            <div className="section-card">
              <div className="section-card-header">
                <h3 className="section-title">AAMI Class Distributions Across Splits</h3>
                <div className="chart-controls">
                  <button
                    className={`chart-toggle-btn ${useLogScale ? 'active' : ''}`}
                    onClick={() => setUseLogScale(true)}
                    title="Logarithmic scale enhances visibility of rare minority classes F and Q"
                  >
                    Log10 Scale
                  </button>
                  <button
                    className={`chart-toggle-btn ${!useLogScale ? 'active' : ''}`}
                    onClick={() => setUseLogScale(false)}
                    title="Linear scale shows raw beat frequencies"
                  >
                    Linear Scale
                  </button>
                </div>
              </div>

              <div className="chart-container">
                <ResponsiveContainer width="100%" height="100%" minHeight={280}>
                  <BarChart

                    data={chartData}
                    margin={{ top: 20, right: 30, left: 10, bottom: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E3D5B8" opacity={0.6} />
                    <XAxis
                      dataKey="name"
                      stroke="#6B5B48"
                      tick={{ fill: '#2B2118', fontWeight: 600 }}
                    />
                    <YAxis
                      stroke="#6B5B48"
                      tick={{ fill: '#6B5B48', fontSize: 12 }}
                      label={{
                        value: useLogScale ? 'log10(Beats)' : 'Number of Beats',
                        angle: -90,
                        position: 'insideLeft',
                        fill: '#6B5B48',
                        fontSize: 12,
                      }}
                    />
                    <Tooltip
                      formatter={(val: any, name: any) => {
                        const numVal = Number(val);
                        return [
                          useLogScale ? `log10 ≈ ${numVal}` : numVal.toLocaleString(),
                          name === 'fit' ? 'Fit (DS1)' : name === 'validation' ? 'Val (DS1)' : 'Held-Out Test (DS2)',
                        ];
                      }}
                      contentStyle={{
                        backgroundColor: '#FFFBF0',
                        border: '1px solid #E3D5B8',
                        borderRadius: 8,
                        fontSize: 13,
                      }}
                    />
                    <Legend
                      formatter={(value) =>
                        value === 'fit'
                          ? 'Fit (DS1)'
                          : value === 'validation'
                          ? 'Validation (DS1)'
                          : 'Held-Out Test (DS2)'
                      }
                    />
                    <Bar dataKey={useLogScale ? 'fitLog' : 'fit'} name="fit" fill="#1F5F5B" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey={useLogScale ? 'validationLog' : 'validation'}
                      name="validation"
                      fill="#8A9A86"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar dataKey={useLogScale ? 'testLog' : 'test'} name="test" fill="#B5532F" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Table summary of counts */}
              <div className="class-table-wrapper">
                <table className="class-table">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Description</th>
                      <th>Fit (DS1)</th>
                      <th>Val (DS1)</th>
                      <th>Test (DS2)</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classes.map((c) => {
                      const fit = data.class_counts.fit[c] || 0;
                      const val = data.class_counts.validation[c] || 0;
                      const test = data.class_counts.test[c] || 0;
                      const total = data.class_counts.total_corrected[c] || fit + val + test;
                      return (
                        <tr key={c}>
                          <td>
                            <span className={`class-pill class-pill-${c.toLowerCase()}`}>{c}</span>
                          </td>
                          <td>{CLASS_DESCRIPTIONS[c]}</td>
                          <td className="tabular-nums">{fit.toLocaleString()}</td>
                          <td className="tabular-nums">{val.toLocaleString()}</td>
                          <td className="tabular-nums">
                            <strong>{test.toLocaleString()}</strong>{' '}
                            <span style={{ color: 'var(--color-text-muted)', fontSize: '0.7rem' }}>
                              ({((test / data.total_test_beats) * 100).toFixed(2)}%)
                            </span>
                          </td>
                          <td className="tabular-nums">{total.toLocaleString()}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Partitioning Breakdown Card */}
            <div className="section-card">
              <div className="section-card-header">
                <h3 className="section-title">MIT-BIH Record Splits</h3>
              </div>

              <div className="split-group">
                <div className="split-group-title">
                  <span>DS1 Fit Records</span>
                  <span>18 records</span>
                </div>
                <div className="records-badge-list">
                  {data.fit_records.map((rec) => (
                    <span key={rec} className="record-chip">{rec}</span>
                  ))}
                </div>
              </div>

              <div className="split-group" style={{ marginTop: 'var(--space-2)' }}>
                <div className="split-group-title">
                  <span>DS1 Validation Records</span>
                  <span>5 records</span>
                </div>
                <div className="records-badge-list">
                  {data.validation_records.map((rec) => (
                    <span key={rec} className="record-chip">{rec}</span>
                  ))}
                </div>
              </div>

              <div className="split-group" style={{ marginTop: 'var(--space-2)' }}>
                <div className="split-group-title">
                  <span>DS2 Held-Out Test Records</span>
                  <span>20 records</span>
                </div>
                <div className="records-badge-list">
                  {data.test_records.map((rec) => (
                    <span key={rec} className="record-chip" style={{ borderColor: 'var(--color-secondary)' }}>
                      {rec}
                    </span>
                  ))}
                </div>
              </div>

              <div className="metric-note" style={{ marginTop: 'auto' }}>
                Records strictly assigned per de Chazal et al. (2004) protocol. Held-out test set DS2 is evaluated only
                once with frozen hyperparameters.
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );

};

export default OverviewView;
