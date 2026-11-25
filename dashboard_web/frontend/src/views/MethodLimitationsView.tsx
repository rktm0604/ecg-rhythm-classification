import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  Clock,
  Database,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import './MethodLimitationsView.css';

export const MethodLimitationsView: React.FC = () => {
  return (
    <div className="method-limitations-view">
      {/* 1. Header */}
      <div className="ml-header">
        <div className="ml-title-row">
          <h2 className="ml-title">Method & Limitations</h2>
          <span className="phase-pill">Academic & Scientific Documentation</span>
        </div>
        <p className="ml-subtitle">
          Comprehensive reference on the ANSI/AAMI EC57:1998 class mapping, de Chazal et al. record partition protocol,
          causal signal windowing, mathematical multi-component risk scoring, and clinical safety constraints.
        </p>
      </div>

      {/* 2. Section 1: AAMI 5-Class Mapping Standard */}
      <section className="ml-card" aria-labelledby="heading-aami">
        <div className="ml-card-header">
          <BookOpen className="ml-card-icon" style={{ color: 'var(--color-primary)' }} size={22} />
          <h3 id="heading-aami" className="ml-card-title">
            1. ANSI/AAMI EC57:1998 Five-Class Mapping
          </h3>
        </div>
        <p className="ml-card-text">
          The MIT-BIH Arrhythmia Database annotates individual heartbeats with over 15 distinct morphological rhythm
          symbols. To enable objective machine learning benchmarking and clinical comparability, ANSI/AAMI EC57:1998
          recommends consolidating these annotations into five standard diagnostic classes:
        </p>

        <div className="ml-table-responsive">
          <table className="ml-table">
            <thead>
              <tr>
                <th>AAMI Class</th>
                <th>Diagnostic Description</th>
                <th>MIT-BIH Beat Annotations</th>
                <th>Clinical Hemodynamics</th>
                <th>DS2 Test Support</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <span className="class-pill class-pill-n">N</span>
                </td>
                <td>
                  <strong>Non-Ectopic / Normal</strong>
                </td>
                <td>
                  <code>N</code> (Normal), <code>L</code> (Left BBB), <code>R</code> (Right BBB), <code>e</code> (Atrial escape), <code>j</code> (Nodal escape)
                </td>
                <td>Standard ventricular depolarization initiated by sinus node or bundle conduction</td>
                <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                  40,300 (88.24%)
                </td>
              </tr>
              <tr>
                <td>
                  <span className="class-pill class-pill-s">S</span>
                </td>
                <td>
                  <strong>Supraventricular Ectopic (SVEB)</strong>
                </td>
                <td>
                  <code>A</code> (Atrial premature), <code>a</code> (Aberrant atrial), <code>J</code> (Nodal premature), <code>S</code> (Supraventricular)
                </td>
                <td>Premature atrial or junctional activation; narrow QRS with irregular cadence</td>
                <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                  1,780 (3.90%)
                </td>
              </tr>
              <tr>
                <td>
                  <span className="class-pill class-pill-v">V</span>
                </td>
                <td>
                  <strong>Ventricular Ectopic (VEB / PVC)</strong>
                </td>
                <td>
                  <code>V</code> (Premature ventricular contraction), <code>E</code> (Ventricular escape)
                </td>
                <td>Ectopic ventricular origin; wide, bizarre QRS morphology, compensatory pause</td>
                <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                  3,199 (7.00%)
                </td>
              </tr>
              <tr>
                <td>
                  <span className="class-pill class-pill-f">F</span>
                </td>
                <td>
                  <strong>Fusion of Ventricular & Normal</strong>
                </td>
                <td>
                  <code>F</code> (Fusion beat)
                </td>
                <td>Hybrid ventricular depolarization resulting from simultaneous sinus and ectopic activation</td>
                <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                  387 (0.85%)
                </td>
              </tr>
              <tr>
                <td>
                  <span className="class-pill class-pill-q">Q</span>
                </td>
                <td>
                  <strong>Unclassifiable / Paced</strong>
                </td>
                <td>
                  <code>/</code> (Paced beat), <code>f</code> (Fusion of paced), <code>Q</code> (Unclassifiable)
                </td>
                <td>Artificial pacemaker spikes or uninterpretable distorted waveforms</td>
                <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                  7 (0.02%)
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="ml-card-text" style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
          * <strong>Excluded Paced Records:</strong> Records <code>102, 104, 107, 217</code> are excluded from standard
          AAMI benchmark evaluations because they are predominantly composed of artificially paced ventricular beats that
          fundamentally alter intrinsic conduction dynamics.
        </p>
      </section>

      {/* 3. Section 2: de Chazal et al. Record Partition Protocol */}
      <section className="ml-card" aria-labelledby="heading-split">
        <div className="ml-card-header">
          <Database className="ml-card-icon" style={{ color: 'var(--color-primary)' }} size={22} />
          <h3 id="heading-split" className="ml-card-title">
            2. Patient-Independent Record Partition Protocol
          </h3>
        </div>
        <p className="ml-card-text">
          Many early ECG classification studies applied random beat-level cross-validation, where beats from the same
          patient appeared in both training and test sets. This introduces severe <strong>intra-patient data leakage</strong>:
          models simply memorize patient-specific morphological signatures, achieving artificial accuracies &gt;99% that
          collapse when evaluated on unseen patients.
        </p>
        <p className="ml-card-text">
          To ensure strict generalization rigor, this project employs a{' '}
          <strong>patient-independent DS1/DS2-style split adapted from de Chazal et al. (2004)</strong>,
          evaluating 43 MIT-BIH records (excluding 4 paced records: 102, 104, 107, 217 and 1 subject-overlap record: 202):
        </p>

        <div className="ml-table-responsive">
          <table className="ml-table">
            <thead>
              <tr>
                <th>Dataset Split</th>
                <th>Record Count</th>
                <th>Patient Records Included</th>
                <th>Total Evaluated Beats</th>
                <th>Role in Evaluation Pipeline</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>DS1 Fit</strong>
                </td>
                <td>18 Records</td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                  101, 106, 108, 109, 112, 114, 115, 116, 118, 119, 121, 122, 124, 203, 205, 207, 208, 209
                </td>
                <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                  37,966 beats
                </td>
                <td>Training classifiers and estimating normal beat baseline reference statistics</td>
              </tr>
              <tr>
                <td>
                  <strong>DS1 Validation</strong>
                </td>
                <td>5 Records</td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                  113, 117, 123, 212, 214
                </td>
                <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                  11,731 beats
                </td>
                <td>Hyperparameter tuning, threshold calibration, and early stopping</td>
              </tr>
              <tr>
                <td>
                  <strong>DS2 Final Test</strong>
                </td>
                <td>20 Records</td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                  100, 103, 105, 111, 200, 201, 210, 213, 215, 219, 220, 221, 222, 223, 228, 230, 231, 232, 233, 234
                </td>
                <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                  45,673 beats
                </td>
                <td>Completely held-out patient evaluation for unbiased generalization reporting</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Section 3: Timeline & Windowing Specifications */}
      <section className="ml-card" aria-labelledby="heading-timeline">
        <div className="ml-card-header">
          <Clock className="ml-card-icon" style={{ color: 'var(--color-primary)' }} size={22} />
          <h3 id="heading-timeline" className="ml-card-title">
            3. Offline vs Causal Signal Windowing & Latency
          </h3>
        </div>
        <p className="ml-card-text">
          A critical architectural focus of this project is the clinical distinction between offline retrospective
          analysis and real-time causal deployment:
        </p>

        <div className="components-grid">
          <div className="comp-box">
            <div className="comp-box-header">
              <span className="comp-box-title">Phase 2: Offline Window</span>
              <span className="comp-box-weight">302.8 ms Latency</span>
            </div>
            <p className="comp-box-desc">
              <strong>Window:</strong> R-90..R+109 samples (200 samples centered around the R-peak).
              <br />
              <strong>Future Context:</strong> Includes 109 samples (302.8 ms at 360 Hz) after the R-peak and
              the subsequent interval rr_next.
              <br />
              <strong>Application:</strong> Retrospective Holter scanning, non-urgent batch record auditing.
            </p>
          </div>

          <div className="comp-box">
            <div className="comp-box-header">
              <span className="comp-box-title">Phase 4: Causal Window</span>
              <span className="comp-box-weight">0 ms Latency</span>
            </div>
            <p className="comp-box-desc">
              <strong>Window:</strong> R-199..R samples (200 samples strictly backward from R-peak).
              <br />
              <strong>Real-Time Constraint:</strong> No future samples permitted (0 ms post-R delay).
              rr_next is unavailable and excluded from feature representations.
              <br />
              <strong>Application:</strong> Bedside telemetry, wearable alert systems, ICU real-time alarms.
            </p>
          </div>

          <div className="comp-box">
            <div className="comp-box-header">
              <span className="comp-box-title">Feature Pipeline</span>
              <span className="comp-box-weight">Normalized</span>
            </div>
            <p className="comp-box-desc">
              <strong>Preprocessing:</strong> Per-beat z-score standardization z = (x - μ) / (σ + 10⁻⁸).
              <br />
              <strong>Downsampling:</strong> 30-sample linear interpolation for Random Forest inputs matching{' '}
              <code>pipeline.py</code>.
              <br />
              <strong>RR Features:</strong> Pre-RR, post-RR (offline only), and local average RR.
            </p>
          </div>
        </div>
      </section>

      {/* 5. Section 4: Mathematical Multi-Component Risk Formula */}
      <section className="ml-card" aria-labelledby="heading-formula">
        <div className="ml-card-header">
          <Scale className="ml-card-icon" style={{ color: 'var(--color-primary)' }} size={22} />
          <h3 id="heading-formula" className="ml-card-title">
            4. Multi-Component Risk Scoring Formula
          </h3>
        </div>
        <p className="ml-card-text">
          Raw machine learning probabilities are insufficient for clinical decision support. This application computes a
          composite risk score R in [0, 100] integrating model predictions, timing irregularity, and morphology:
        </p>

        <div className="formula-box">
          <span className="formula-title">Composite Risk Score Formulation</span>
          <div className="formula-math">
            {"R = 100 × [0.60 × A + 0.25 × I + 0.15 × M]"}
          </div>
          <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
            where A is model severity, I is rhythm irregularity, and M is morphology deviation (all normalized to [0, 1]).
          </span>
        </div>

        <div className="components-grid">
          <div className="comp-box">
            <div className="comp-box-header">
              <span className="comp-box-title">Model Severity (A)</span>
              <span className="comp-box-weight">Weight 60%</span>
            </div>
            <p className="comp-box-desc">
              Weighted sum of calibrated ectopic class probabilities:
              <br />
              <strong>{"A = 1.0·P(V) + 0.7·P(S) + 0.6·P(F) + 0.5·P(Q)"}</strong>
              <br />
              Reflects the hemodynamic danger of ventricular and supraventricular arrhythmias.
            </p>
          </div>

          <div className="comp-box">
            <div className="comp-box-header">
              <span className="comp-box-title">Rhythm Irregularity (I)</span>
              <span className="comp-box-weight">Weight 25%</span>
            </div>
            <p className="comp-box-desc">
              Derived from coupling intervals and heuristic pause ratios:
              <br />
              • <strong>Prematurity Index (PI):</strong> rr_prev / rr_local (PI &lt; 0.85 indicates prematurity).
              <br />
              • <strong>Pause Ratio (PR):</strong> rr_next / rr_local (PR &gt; 1.15 indicates subsequent compensatory pause).
              <br />
              • <strong>Pair-Sum Ratio (SR):</strong> (rr_prev + rr_next) / (2 × rr_local). Pattern consistent with full compensatory pause if PI &lt; 0.85, PR &gt; 1.15, and SR ∈ [0.9, 1.1]; pattern consistent with reset rhythm if PI &lt; 0.85 and SR &lt; 0.9.
            </p>
          </div>

          <div className="comp-box">
            <div className="comp-box-header">
              <span className="comp-box-title">Morphology Deviation (M)</span>
              <span className="comp-box-weight">Weight 15%</span>
            </div>
            <p className="comp-box-desc">
              Robust z-score deviations from DS1-fit normal beat reference distributions:
              <br />
              <strong>{"z = |x - median| / (1.4826 × max(MAD, ε))"}</strong>
              <br />
              combining R-peak amplitude (z_amp), derivative QRS duration (z_qrs), and area asymmetry (z_asym). In Phase 4 causal-at-R, only causal features (z_amp) are evaluated.
            </p>
          </div>
        </div>

        <div className="components-grid" style={{ marginTop: 'var(--space-2)' }}>
          <div className="comp-box">
            <span className="comp-box-title" style={{ color: 'var(--color-level-low)' }}>
              {"LOW Risk (R < 25) · Provisional"}
            </span>
            <p className="comp-box-desc">
              Normal sinus cadence, standard QRS morphology, low ectopic probability. Routine monitoring recommended.
            </p>
          </div>

          <div className="comp-box">
            <div className="comp-box-title" style={{ color: 'var(--color-level-moderate)' }}>
              {"MODERATE Risk (25 ≤ R < 60) · Provisional"}
            </div>
            <p className="comp-box-desc">
              Isolated supraventricular ectopy, mild prematurity, or borderline morphology widening. Clinical review advised.
            </p>
          </div>

          <div className="comp-box">
            <div className="comp-box-title" style={{ color: 'var(--color-level-high)' }}>
              {"HIGH Risk (R ≥ 60) · Provisional"}
            </div>
            <p className="comp-box-desc">
              Frequent ventricular ectopy (VEB), marked QRS prolongation, full compensatory pause. Prompt evaluation required.
            </p>
          </div>
        </div>

        {/* CR-11: How the Levels Behave on DS2 Held-Out Test Set */}
        <div style={{ marginTop: 'var(--space-4)' }}>
          <h4 style={{ fontSize: 'var(--font-size-sm)', fontFamily: 'var(--font-heading)', margin: '0 0 var(--space-2) 0', color: 'var(--color-text)' }}>
            How the Screening Levels Behave on DS2 (Evaluated Once across 45,673 Test Beats)
          </h4>
          <div className="ml-table-responsive">
            <table className="ml-table">
              <thead>
                <tr>
                  <th>Provisional Risk Level</th>
                  <th>Normal N (40,300)</th>
                  <th>Supraventricular S (1,780)</th>
                  <th>Ventricular V (3,199)</th>
                  <th>Fusion F (387)</th>
                  <th>Unknown Q (7)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <span className="level-badge level-badge-low" style={{ padding: '2px 8px', borderRadius: 4, fontWeight: 700, fontSize: '11px' }}>
                      LOW (R &lt; 25)
                    </span>
                  </td>
                  <td className="tabular-nums">
                    <strong>33,107</strong> (82.15%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 81.78% – 82.52%</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>677</strong> (38.03%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 35.81% – 40.31%</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>41</strong> (1.28%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 0.94% – 1.74%</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>350</strong> (90.44%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 87.09% – 93.02%</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>3</strong> (42.86%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 15.82% – 74.95%</span>
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="level-badge level-badge-moderate" style={{ padding: '2px 8px', borderRadius: 4, fontWeight: 700, fontSize: '11px' }}>
                      MODERATE (25 ≤ R &lt; 60)
                    </span>
                  </td>
                  <td className="tabular-nums">
                    <strong>7,137</strong> (17.71%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 17.34% – 18.08%</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>564</strong> (31.69%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 29.57% – 33.88%</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>480</strong> (15.00%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 13.81% – 16.29%</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>35</strong> (9.04%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 6.54% – 12.37%</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>4</strong> (57.14%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 25.05% – 84.18%</span>
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="level-badge level-badge-high" style={{ padding: '2px 8px', borderRadius: 4, fontWeight: 700, fontSize: '11px' }}>
                      HIGH (R ≥ 60)
                    </span>
                  </td>
                  <td className="tabular-nums">
                    <strong>54</strong> (0.13%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 0.10% – 0.18%</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>539</strong> (30.28%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 28.20% – 32.45%</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>2,678</strong> (83.71%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 82.40% – 84.95%</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>2</strong> (0.52%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 0.14% – 1.86%</span>
                  </td>
                  <td className="tabular-nums">
                    <strong>0</strong> (0.00%)
                    <br />
                    <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>95% CI: 0.00% – 35.43%</span>
                  </td>
                </tr>
                <tr>
                  <td>
                    <span style={{ padding: '2px 8px', borderRadius: 4, fontWeight: 700, fontSize: '11px', backgroundColor: '#EDE4D0', color: 'var(--color-text-muted)' }}>
                      INCONCLUSIVE (Q &lt; 0.50)
                    </span>
                  </td>
                  <td className="tabular-nums">
                    <strong>2</strong> (0.00%)
                  </td>
                  <td className="tabular-nums">
                    <strong>0</strong> (0.00%)
                  </td>
                  <td className="tabular-nums">
                    <strong>0</strong> (0.00%)
                  </td>
                  <td className="tabular-nums">
                    <strong>0</strong> (0.00%)
                  </td>
                  <td className="tabular-nums">
                    <strong>0</strong> (0.00%)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: 'var(--space-2)', lineHeight: 1.4 }}>
            <strong>Transparent Error Disclosure:</strong> 41 Ventricular ectopic (V) beats (1.28%) and 677 Supraventricular ectopic (S) beats (38.03%) fall into LOW risk, primarily due to non-premature coupling or subtle morphology. 350 Fusion (F) beats (90.44%) land in LOW risk because Random Forest has 0.00 recall for F beats and classifies them as normal N beats. This table honestly documents the empirical behavior of provisional screening levels on held-out test data.
          </p>
        </div>
      </section>

      {/* 6. Section 5: Technical Limitations & Clinical Disclaimer */}
      <section className="ml-card" aria-labelledby="heading-limitations">
        <div className="ml-card-header">
          <ShieldAlert className="ml-card-icon" style={{ color: 'var(--color-secondary)' }} size={22} />
          <h3 id="heading-limitations" className="ml-card-title">
            5. Technical Limitations & Clinical Guardrails
          </h3>
        </div>

        <div className="limitations-grid">
          <div className="limitation-item">
            <h4 className="limitation-title">
              <AlertTriangle size={16} /> Extreme Class Imbalance
            </h4>
            <p className="limitation-desc">
              The MIT-BIH test set is severely dominated by normal sinus rhythm (N = 40,300, 88.24%). Consequently,
              overall accuracy (e.g. RF 94.44%) is heavily skewed by the majority class and must never be reported without
              the macro-averaged F1 score (0.3860).
            </p>
          </div>

          <div className="limitation-item">
            <h4 className="limitation-title">
              <AlertTriangle size={16} /> Zero Recall on Minority Classes (F & Q)
            </h4>
            <p className="limitation-desc">
              Due to scarce training examples (only 31 F beats and 4 Q beats in DS1 fit), the Random Forest model achieved{' '}
              <strong>0.00 recall for both F and Q</strong> on DS2 test beats, and 1D-CNN achieved 0.00 recall for Q. The
              application displays mandatory low-recall warnings when such beats are suspected.
            </p>
          </div>

          <div className="limitation-item">
            <h4 className="limitation-title">
              <AlertTriangle size={16} /> Single-Lead Representation (MLII)
            </h4>
            <p className="limitation-desc">
              All evaluations are conducted exclusively on modified limb lead II (MLII). In clinical practice, multi-lead
              12-lead ECGs provide essential spatial cardiac vectors; single-lead rhythms cannot diagnose ischemia or bundle
              branch blocks definitively.
            </p>
          </div>

          <div className="limitation-item">
            <h4 className="limitation-title">
              <AlertTriangle size={16} /> Inconclusive Quality Guardrail (Q &lt; 0.50)
            </h4>
            <p className="limitation-desc">
              When baseline wander, saturation clipping, or high-frequency muscle noise degrades the signal quality below
              0.50, the risk categorization engine strictly overrides any model output to <code>INCONCLUSIVE</code> to prevent
              misleading diagnostic suggestions.
            </p>
          </div>
        </div>

        {/* Mandatory Academic Prototype Disclaimer */}
        <div className="disclaimer-callout" role="alert">
          <ShieldAlert className="disclaimer-callout-icon" size={26} />
          <div>
            <h4 className="disclaimer-callout-title">Non-Medical Academic Device Disclaimer</h4>
            <p className="disclaimer-callout-text">
              <strong>Academic prototype only. Not a medical device. Not for diagnosis or treatment.</strong> This software
              was developed exclusively as an educational and research artifact for the Semester 5 Software Engineering
              curriculum. It has not received FDA, CE-mark, or regulatory clearance for clinical diagnostics. All predictions,
              risk scores, and waveform analyses must be interpreted under qualified medical supervision and cannot replace
              professional clinical judgment.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};

export default MethodLimitationsView;
