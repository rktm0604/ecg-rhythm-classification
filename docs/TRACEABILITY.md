# Requirements Traceability Matrix (Master Prompt to Implementation)

This document establishes bidirectional traceability between all requirements of the **ECG Rhythm Classification Academic Web Application** and their concrete implementations, API endpoints, and verification tests.

---

## 1. Governance, Integrity, and Architecture

| Requirement ID | Requirement Description | Implementation Location | Verification Tests | Status |
| :--- | :--- | :--- | :--- | :--- |
| **GOV-01** | Never modify legacy `app.py` or base training files | Legacy files preserved unchanged | `git status`, diff check against `661c91b` | **VERIFIED** |
| **GOV-02** | No raw MIT-BIH file I/O at runtime; read only from saved artifacts | `dashboard_web/backend/app/artifacts.py` | `test_artifacts.py` | **VERIFIED** |
| **GOV-03** | No model retraining at runtime; frozen CPU checkpoints | `dashboard_web/backend/app/inference.py` | `test_models_loaded_cpu` in `test_inference.py` | **VERIFIED** |
| **GOV-04** | Bit-for-bit inference parity against saved Phase 2/4 artifacts | `dashboard_web/backend/app/inference.py` | `test_cnn_exact_parity_against_stored_predictions` | **VERIFIED** |
| **GOV-05** | Mandatory non-medical academic prototype disclaimer | `DisclaimerBanner.tsx`, `MethodLimitationsView.tsx` | `App.test.tsx`, `MethodLimitationsView.test.tsx` | **VERIFIED** |
| **ARCH-01** | Separation of Concerns: FastAPI Backend + React/TypeScript Frontend | `dashboard_web/backend/`, `dashboard_web/frontend/` | Full Pytest + Vitest suites | **VERIFIED** |
| **ARCH-02** | Academic Cream Palette Design System (`#FAF3E0`, `#FFFBF0`, `#1F5F5B`) | `dashboard_web/frontend/src/tokens.css` | Vitest + build checks | **VERIFIED** |

---

## 2. Review Dashboard (5 Views)

### View 1: Overview
| Requirement ID | Requirement Description | Implementation Location | Verification Tests | Status |
| :--- | :--- | :--- | :--- | :--- |
| **OV-01** | DS2 test set size: exactly 45,673 beats | `OverviewView.tsx`, `/api/phase2/summary` | `OverviewView.test.tsx`, `test_api.py` | **VERIFIED** |
| **OV-02** | RF Macro-F1 (0.3860), Acc (94.44%) & CNN Macro-F1 (0.2855), Acc (73.35%) | `OverviewView.tsx` | `OverviewView.test.tsx` | **VERIFIED** |
| **OV-03** | Mandatory adjacent warning: RF 94.44% acc dominated by class N; F/Q recall 0.00 | `OverviewView.tsx` | `OverviewView.test.tsx` | **VERIFIED** |
| **OV-04** | Class distribution visualization with Log10 vs Linear toggle | `OverviewView.tsx` | `OverviewView.test.tsx` | **VERIFIED** |
| **OV-05** | Display 43 patient record split chips (18 fit, 5 val, 20 test) | `OverviewView.tsx` | `OverviewView.test.tsx` | **VERIFIED** |

### View 2: Model Comparison
| Requirement ID | Requirement Description | Implementation Location | Verification Tests | Status |
| :--- | :--- | :--- | :--- | :--- |
| **MC-01** | Dual-split table comparing DS1 validation vs DS2 test across all 4 models | `ModelComparisonView.tsx`, `/api/phase2/models` | `ModelComparisonView.test.tsx` | **VERIFIED** |
| **MC-02** | Model selector tabs (Random Forest, 1D-CNN, Majority, RR-only) | `ModelComparisonView.tsx` | `ModelComparisonView.test.tsx` | **VERIFIED** |
| **MC-03** | 5-class table with precision, recall, F1, support, and low-recall flags | `ModelComparisonView.tsx` | `ModelComparisonView.test.tsx` | **VERIFIED** |
| **MC-04** | Interactive 5×5 confusion matrix with strictly labeled axes & cell inspection | `ModelComparisonView.tsx` | `ModelComparisonView.test.tsx` | **VERIFIED** |

### View 3: Offline vs Causal
| Requirement ID | Requirement Description | Implementation Location | Verification Tests | Status |
| :--- | :--- | :--- | :--- | :--- |
| **OC-01** | Timeline diagram: Phase 2 (R-90..R+109, 302.8ms delay) vs Phase 4 (R-199..R, 0ms) | `OfflineVsCausalView.tsx` | `OfflineVsCausalView.test.tsx` | **VERIFIED** |
| **OC-02** | Distinct beat population warning banner (45,673 vs 45,693, $\Delta = +20$) | `OfflineVsCausalView.tsx` | `OfflineVsCausalView.test.tsx` | **VERIFIED** |
| **OC-03** | Summary delta cards: RF F1 (-0.76%), CNN F1 (+6.05%), RR collapse (-9.50%) | `OfflineVsCausalView.tsx` | `OfflineVsCausalView.test.tsx` | **VERIFIED** |
| **OC-04** | Per-class comparative table with deltas and support | `OfflineVsCausalView.tsx` | `OfflineVsCausalView.test.tsx` | **VERIFIED** |
| **OC-05** | Isolated error boundary preventing view crash if Phase 4 artifacts missing | `OfflineVsCausalView.tsx` | `OfflineVsCausalView.test.tsx` | **VERIFIED** |

### View 4: Test Predictions
| Requirement ID | Requirement Description | Implementation Location | Verification Tests | Status |
| :--- | :--- | :--- | :--- | :--- |
| **TP-01** | Browse and filter 45,673 saved DS2 predictions by model, class, record, outcome | `TestPredictionsView.tsx`, `/api/phase2/predictions` | `TestPredictionsView.test.tsx`, `test_api.py` | **VERIFIED** |
| **TP-02** | Mandatory query drill: True Class = Q + Record = All returns exactly 7 rows | `TestPredictionsView.tsx` | `TestPredictionsView.test.tsx`, `test_negative_injection.py` | **VERIFIED** |
| **TP-03** | Zero-match guardrail: True Class = Q + Record = 100 returns 0 rows; controls stay active | `TestPredictionsView.tsx` | `TestPredictionsView.test.tsx`, `test_negative_injection.py` | **VERIFIED** |
| **TP-04** | Pagination controls (25, 50, 100 per page) and total matching count | `TestPredictionsView.tsx` | `TestPredictionsView.test.tsx` | **VERIFIED** |

### View 6: Method & Limitations
| Requirement ID | Requirement Description | Implementation Location | Verification Tests | Status |
| :--- | :--- | :--- | :--- | :--- |
| **ML-01** | Complete ANSI/AAMI EC57:1998 mapping table (15+ annotations to N, S, V, F, Q) | `MethodLimitationsView.tsx` | `MethodLimitationsView.test.tsx` | **VERIFIED** |
| **ML-02** | Explanation of excluded paced records (102, 104, 107, 217) | `MethodLimitationsView.tsx` | `MethodLimitationsView.test.tsx` | **VERIFIED** |
| **ML-03** | Justification of patient-independent de Chazal record partition protocol | `MethodLimitationsView.tsx` | `MethodLimitationsView.test.tsx` | **VERIFIED** |
| **ML-04** | Mathematical risk scoring equations, weights (0.60, 0.25, 0.15), and z-score stats | `MethodLimitationsView.tsx` | `MethodLimitationsView.test.tsx` | **VERIFIED** |
| **ML-05** | Academic prototype disclaimer and class imbalance technical limitations | `MethodLimitationsView.tsx` | `MethodLimitationsView.test.tsx` | **VERIFIED** |

---

## 3. Check a Heartbeat (View 5 / Main User View)

| Requirement ID | Requirement Description | Implementation Location | Verification Tests | Status |
| :--- | :--- | :--- | :--- | :--- |
| **CH-01** | Model toggle (Random Forest default vs 1D-CNN) | `CheckHeartbeatView.tsx`, `/api/analyze` | `CheckHeartbeatView.test.tsx` | **VERIFIED** |
| **CH-02** | Timeline toggle (Phase 2 Offline vs Phase 4 Causal with disabled $rr_{\text{next}}$) | `CheckHeartbeatView.tsx` | `CheckHeartbeatView.test.tsx` | **VERIFIED** |
| **CH-03** | Preset sample beat chips (N, V, S, F, Q) loaded from `/api/samples` | `CheckHeartbeatView.tsx`, `sample_beats.json` | `CheckHeartbeatView.test.tsx`, `test_api.py` | **VERIFIED** |
| **CH-04** | Pasted waveform input and CSV row upload (200 samples) | `CheckHeartbeatView.tsx` | `CheckHeartbeatView.test.tsx` | **VERIFIED** |
| **CH-05** | 200-sample Recharts ECG waveform trace with R-peak marker & QRS band | `CheckHeartbeatView.tsx` | `CheckHeartbeatView.test.tsx` | **VERIFIED** |
| **CH-06** | Calibrated 5-class probability distribution bars with Shannon entropy $H$ | `CheckHeartbeatView.tsx` | `CheckHeartbeatView.test.tsx` | **VERIFIED** |
| **CH-07** | 3-level Risk Category Badge: LOW (<30), MODERATE (30..70), HIGH (>70), INCONCLUSIVE | `CheckHeartbeatView.tsx`, `risk_engine.py` | `CheckHeartbeatView.test.tsx`, `test_risk_engine.py` | **VERIFIED** |
| **CH-08** | "Why" Decomposition Panel ($A, I, M$ cards with exact mathematical formula) | `CheckHeartbeatView.tsx`, `risk_engine.py` | `CheckHeartbeatView.test.tsx`, `test_risk_engine.py` | **VERIFIED** |
| **CH-09** | Signal Quality Panel ($Q$, $f_{\text{flat}}, f_{\text{clip}}, f_{\text{noise}}$); $Q < 0.50 \to \text{INCONCLUSIVE}$ | `CheckHeartbeatView.tsx`, `signal_analysis.py` | `CheckHeartbeatView.test.tsx`, `test_signal_analysis.py` | **VERIFIED** |
| **CH-10** | Model Reliability Panel: DS2 precision/recall with warning if recall < 0.20 | `CheckHeartbeatView.tsx`, `artifacts.py` | `CheckHeartbeatView.test.tsx`, `test_api.py` | **VERIFIED** |
| **CH-11** | Multi-beat sequence burden summary with Wilson 95% CIs and HRV metrics | `risk_engine.py`, `/api/analyze` | `test_risk_engine.py` | **VERIFIED** |

---

## 4. Signal Processing & Mathematical Risk Engine

| Requirement ID | Requirement Description | Implementation Location | Verification Tests | Status |
| :--- | :--- | :--- | :--- | :--- |
| **SIG-01** | Median baseline subtraction using first 20 samples | `dashboard_web/backend/app/signal_analysis.py` | `test_signal_analysis.py` | **VERIFIED** |
| **SIG-02** | R-peak amplitude and polarity extraction | `dashboard_web/backend/app/signal_analysis.py` | `test_signal_analysis.py` | **VERIFIED** |
| **SIG-03** | Half-amplitude QRS duration calculation in milliseconds | `dashboard_web/backend/app/signal_analysis.py` | `test_signal_analysis.py` | **VERIFIED** |
| **SIG-04** | Symmetric rectified area asymmetry about R-peak | `dashboard_web/backend/app/signal_analysis.py` | `test_signal_analysis.py` | **VERIFIED** |
| **SIG-05** | Prematurity Index ($PI$) and Compensatory Pause Ratio ($CPR$) | `dashboard_web/backend/app/signal_analysis.py` | `test_signal_analysis.py` | **VERIFIED** |
| **SIG-06** | Signal quality score $Q \in [0, 1]$ with artifact fractions | `dashboard_web/backend/app/signal_analysis.py` | `test_signal_analysis.py` | **VERIFIED** |
| **RSK-01** | Model severity score $A = \sum w_c P_c$ with clinical arrhythmia weights | `dashboard_web/backend/app/risk_engine.py` | `test_risk_engine.py` | **VERIFIED** |
| **RSK-02** | Rhythm irregularity score $I$ integrating prematurity and compensatory pause | `dashboard_web/backend/app/risk_engine.py` | `test_risk_engine.py` | **VERIFIED** |
| **RSK-03** | Morphology deviation score $M$ using robust z-scores vs DS1 normal beats | `dashboard_web/backend/app/risk_engine.py` | `test_risk_engine.py` | **VERIFIED** |
| **RSK-04** | Composite risk score: $R = 100 \cdot (0.60 A + 0.25 I + 0.15 M)$ | `dashboard_web/backend/app/risk_engine.py` | `test_risk_engine.py` | **VERIFIED** |
| **RSK-05** | Confidence score $C = (1 - H) \cdot Q$ with guardrail warning if $C < 0.60$ | `dashboard_web/backend/app/risk_engine.py` | `test_risk_engine.py` | **VERIFIED** |
| **RSK-06** | Wilson score interval for ectopic burden percentage (95% CI) | `dashboard_web/backend/app/risk_engine.py` | `test_risk_engine.py` | **VERIFIED** |
| **RSK-07** | HRV metrics computation (SDNN, RMSSD, pNN50, Mean Heart Rate) | `dashboard_web/backend/app/risk_engine.py` | `test_risk_engine.py` | **VERIFIED** |

---

## 5. Revision 3: Upload ECG (WAV) Overhaul & Recommendation Engine v2

| Requirement ID | Requirement Description | Implementation Location | Verification Tests | Status |
| :--- | :--- | :--- | :--- | :--- |
| **WAV-R3-01** | Client-side RIFF WAV header parser & pre-flight validation | `dashboard_web/frontend/src/utils/wavParser.ts` | `wavParser.test.ts` | **VERIFIED** |
| **WAV-R3-02** | Stereo channel, polarity inversion, and `fs_override` controls | `wav_processor.py`, `routers/wav.py`, `UploadEcgView.tsx` | `test_wav_pipeline.py` | **VERIFIED** |
| **WAV-R3-03** | Non-diagnostic demo recording labels (W-11) | `dashboard_web/backend/app/routers/wav.py` | `UploadEcgView.test.tsx` | **VERIFIED** |
| **PIPE-R3-01** | Boundary edge-beat skipping without padding or RR copy (W-01) | `dashboard_web/backend/app/routers/ecg.py` | `test_r3_reproductions.py`, `test_r3_edge_cases.py` | **VERIFIED** |
| **PIPE-R3-02** | 90th-percentile nearest-rank recording level (W-04) | `dashboard_web/backend/app/routers/ecg.py` | `test_r3_reproductions.py` | **VERIFIED** |
| **PIPE-R3-03** | Certainty $C$ without `%`, distinct from class probability (W-05) | `formatters.ts`, `UploadEcgView.tsx` | `formatters.test.ts`, `test_ecg_pipeline.py` | **VERIFIED** |
| **PIPE-R3-04** | Wilson 95% intervals for ectopic & flagged beat burdens (W-06) | `risk_engine.py`, `formatters.ts` | `test_r3_reproductions.py`, `formatters.test.ts` | **VERIFIED** |
| **PIPE-R3-05** | Shared `fmt.*` formatters & DOM float leak check (W-02, W-12) | `formatters.ts`, `viewsTextSanity.test.tsx` | `viewsTextSanity.test.tsx` | **VERIFIED** |
| **EDIT-R3-01** | `EcgViewer` canvas + fixed-radius SVG markers + keyboard/undo (W-09) | `EcgViewer.tsx`, `ecgSession.ts` | `shared.test.tsx`, `ecgSession.test.ts` | **VERIFIED** |
| **EDIT-R3-02** | Re-analysis on `custom_peaks` & stale results banner | `routers/ecg.py`, `UploadEcgView.tsx` | `test_ecg_pipeline.py` | **VERIFIED** |
| **REC-R3-01** | Recommendation Engine v2 deterministic T0–T4 & ladder (W-13..W-15) | `recommendation_engine.py`, `recommendation_rules.json` | `test_recommendations.py`, `test_r3_edge_cases.py` | **VERIFIED** |
| **REC-R3-02** | WCAG 2.1 AA contrast token pairs ($\ge 4.5:1$ text) | `tokens.css`, `scripts/check_contrast.mjs` | `scripts/check_contrast.mjs` (20/20 pass) | **VERIFIED** |
| **QA-R3-01** | Multi-session determinism & bundle size $\le 250\text{ KB}$ gzip | `scripts/verify_r3_qa.py` | `scripts/verify_r3_qa.py` (207.93 KB gzip) | **VERIFIED** |
