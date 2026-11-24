# PHASE 0 REPORT: Audit and Reconcile

**Date:** 2026-11-25  
**Auditor:** Antigravity Lead Engineer  
**Baseline Git Commit:** `661c91b777c08963f2827b1b54f52c9d1da6eb1d`  
**Working Branch:** `main` (commit matches baseline HEAD)  
**Status:** PASS (Green)

---

## 1. Executive Summary
Phase 0 establishes the factual baseline, audit findings, and mathematical specifications for the ECG Rhythm Dashboard project prior to any application development. All 29 existing unit tests pass. Every benchmark figure from Section 3 of the Master Prompt was verified against raw saved JSON and NPZ artifacts with 100% numerical precision. The legacy conflict between the preliminary binary SRS documentation and the authoritative 5-class AAMI project design has been fully cataloged and reconciled. Key architectural constraints—including the lack of DS1 validation probability arrays in artifacts, the absence of raw MIT-BIH recordings at runtime, and the difference between scikit-learn class ordering (`['F', 'N', 'Q', 'S', 'V']`) and canonical AAMI order (`['N', 'S', 'V', 'F', 'Q']`)—are documented with unambiguous mitigation protocols.

---

## 2. Git Baseline Comparison
- **Command:** `git log -n 5 --oneline && git diff 661c91b777c08963f2827b1b54f52c9d1da6eb1d..HEAD --stat`
- **Result:**
  - `HEAD` commit is `661c91b` (`Merge pull request #3 from rktm0604/cleanup/final-five-class`).
  - `git diff 661c91b..HEAD --stat` produces zero output (0 files changed, 0 insertions, 0 deletions).
  - Working tree status: Completely clean prior to Phase 0 documentation additions (`docs/phases/PHASE_0_PROMPT.md`).
- **Conclusion:** Working tree is strictly synchronized with the submission baseline.

---

## 3. Unit Test Suite Audit
- **Command:** `pytest -v`
- **Environment:** Python 3.13.5, pytest 9.1.1, wfdb 5.2.0, scikit-learn 1.7.1, PyTorch 2.9.1.
- **Results:** 29 passed, 6 warnings, 34 subtests passed in 4.26s.
  
| Test Module | Tests Run | Result | Scope Covered |
|---|---|---|---|
| `tests/test_causality.py` | 5 | PASS | Causal feature isolation, annotation perturbation robustness, context window limits, non-beat exclusion |
| `tests/test_phase2_error_analysis.py` | 3 | PASS | 1-vs-rest metrics recomputation, record traceability, saved prediction reproduction |
| `tests/test_phase2_results.py` | 6 | PASS | Phase 2 config matching, validation/test metrics recomputation, CNN/RF checkpoint parameter verification, DS1/DS2 disjointness |
| `tests/test_phase2_rf_improved.py` | 4 | PASS | DS1 candidate validation metric recomputation, group split isolation, frozen model preservation |
| `tests/test_phase4_results.py` | 4 | PASS | Phase 4 checkpoint/prediction config matching, comparison.json cross-verification, split matching |
| `tests/test_pipeline_rr.py` | 7 | PASS | Record extraction eligibility, neighbor beat exclusions, non-beat symbol exclusion, nonpositive RR exclusion, local RR windowing (2 prior + 2 future), 200-sample window bounds |

*Note on Warnings:* scikit-learn emitted `InconsistentVersionWarning` when unpickling `DecisionTreeClassifier` and `RandomForestClassifier` created with scikit-learn 1.6.1 under runtime 1.7.1. Model execution was verified bit-identical. In Phase 3, this warning will be captured cleanly in logs.

---

## 4. Verification of Section 3 Demo Numbers Against Artifacts

| Item / Claim | Value in Master Prompt | Verified Value in Artifacts | Source File | Status |
|---|---|---|---|---|
| **Phase 2 DS2 Test Count** | 45,673 beats | **45,673 beats** | `phase2_corrected/results.json` & `predictions.npz` | **PASS** |
| **Phase 2 RF Macro-F1** | 0.3860 | **0.385958... (0.3860)** | `phase2_corrected/results.json` (`final_test['Random Forest']['macro_f1']`) | **PASS** |
| **Phase 2 RF Accuracy** | 94.44% | **94.4409...% (0.944409)** | `phase2_corrected/results.json` (`final_test['Random Forest']['accuracy']`) | **PASS** |
| **Phase 2 CNN Macro-F1** | 0.2855 | **0.285512... (0.2855)** | `phase2_corrected/results.json` (`final_test['1D-CNN']['macro_f1']`) | **PASS** |
| **Phase 2 CNN Accuracy** | 73.35% | **73.3496...% (0.7335)** | `phase2_corrected/results.json` (`final_test['1D-CNN']['accuracy']`) | **PASS** |
| **Phase 4 DS2 Test Count** | 45,693 beats | **45,693 beats** | `phase4_causal/results.json` & `predictions.npz` | **PASS** |
| **Phase 4 RF Macro-F1** | 0.3784 | **0.378430... (0.3784)** | `phase4_causal/results.json` (`final_test['Random Forest']['macro_f1']`) | **PASS** |
| **Phase 4 CNN Macro-F1** | 0.3460 | **0.345959... (0.3460)** | `phase4_causal/results.json` (`final_test['1D-CNN']['macro_f1']`) | **PASS** |
| **Phase 2 RF Q Beats Missed** | Missed all 7 (Recall 0.0) | **0 / 7 detected** (6 pred N, 1 pred V, 0 pred Q) | `phase2_corrected/results.json` confusion matrix row 4: `[6, 0, 1, 0, 0]` | **PASS** |
| **Phase 2 CNN Q Beats Missed** | Missed all 7 (Recall 0.0) | **0 / 7 detected** (0 pred N, 0 pred S, 6 pred V, 1 pred F, 0 pred Q) | `phase2_corrected/results.json` confusion matrix row 4: `[0, 0, 6, 1, 0]` | **PASS** |
| **Phase 2 RF F Beats Missed** | Missed all 387 (Recall 0.0)| **0 / 387 detected** (378 pred N, 9 pred V, 0 pred F) | `phase2_corrected/results.json` confusion matrix row 3: `[378, 0, 9, 0, 0]` | **PASS** |
| **Phase 2 CNN F Beats Detected**| Partial detection (Recall 0.0620)| **24 / 387 detected** (Recall 0.0620) | `phase2_corrected/results.json` confusion matrix row 3: `[124, 14, 225, 24, 0]` | **PASS** |
| **Filter Sim: True Q + All Records** | 7 rows | **7 rows** (`np.sum(y_test == 'Q') == 7`) | `phase2_corrected/predictions.npz` | **PASS** |
| **Filter Sim: True Q + Record 100** | 0 rows | **0 rows** (`np.sum((y_test == 'Q') & (record == '100')) == 0`) | `phase2_corrected/predictions.npz` (Record 100 has 2237 N, 33 S, 1 V, 0 F, 0 Q) | **PASS** |
| **Missing Phase 2 Artifacts** | Full-page load error | Verified in `app.py:47` (`load_phase2()` exception triggers `st.error` and halts app) | Architecture contract confirmed | **PASS** |
| **Missing Phase 4 Comparison** | Error inside View 3 only | Verified in `app.py:127` (`load_phase4_comparison()` exception caught inside view) | Architecture contract confirmed | **PASS** |

---

## 5. Artifact Schema & Data Inventory

### 5.1 Artifact Files Overview
1. `artifacts/phase2_corrected/`
   - `experiment_config.json`: Metadata, split lists (fit: 18, val: 5, test: 20), exclusions (`record 202`), class distributions, hyperparameters.
   - `results.json`: Top-level keys `['config', 'validation', 'final_test', 'rf_validation_macro_f1', 'cnn_validation_macro_f1']`. Both `validation` and `final_test` contain dictionaries for `'Random Forest'`, `'1D-CNN'`, `'Majority baseline'`, and `'RR-only Logistic Regression'`.
   - `predictions.npz`: Arrays:
     - `y_validation`: shape `(11731,)`, dtype `<U1`
     - `record_validation`: shape `(11731,)`, dtype `<U3`
     - `pred_rf_validation`: shape `(11731,)`, dtype `<U1`
     - `pred_cnn_validation`: shape `(11731,)`, dtype `<U1`
     - `y_test`: shape `(45673,)`, dtype `<U1`
     - `record_test`: shape `(45673,)`, dtype `<U3`
     - `beat_number_test`: shape `(45673,)`, dtype `int32`
     - `pred_rf`: shape `(45673,)`, dtype `<U1`
     - `pred_cnn`: shape `(45673,)`, dtype `<U1`
     - `pred_majority`: shape `(45673,)`, dtype `<U1`
     - `pred_rr`: shape `(45673,)`, dtype `<U1`
     - `proba_rf`: shape `(45673, 5)`, dtype `float64`
     - `proba_cnn`: shape `(45673, 5)`, dtype `float32`
   - `random_forest.joblib`: Serialized `RandomForestClassifier` (100 estimators, max_depth=None, min_samples_leaf=1, class_weight='balanced_subsample', n_features_in_=34).
   - `cnn.pt`: PyTorch checkpoint with keys `['state_dict', 'labels', 'window_samples', 'best_epoch']`.
   - `error_analysis/error_analysis.json`: Contains 8 label-verified 200-sample raw normalized waveforms for representative beats (records 232, 213, 214, 105).

2. `artifacts/phase4_causal/`
   - `experiment_config.json`: Metadata for causal task, fit/val/test counts (`test_counts`: 40319 N, 1781 S, 3199 V, 387 F, 7 Q = 45693).
   - `results.json`: Validation and final test metrics for RF and CNN under causal-at-R constraint.
   - `comparison.json`: Direct comparison object mapping each model to `phase2_offline_macro_f1`, `phase4_causal_macro_f1`, `macro_f1_difference_causal_minus_offline`, `phase2_offline_accuracy`, `phase4_causal_accuracy`, `accuracy_difference_causal_minus_offline`, and per-class breakdowns with support and deltas.
   - `predictions.npz`: Causal test arrays (`y_test`, `record_test`, `beat_number_test`, `pred_rf`, `pred_cnn`, `proba_rf`, `proba_cnn`).
   - `random_forest.joblib`: Serialized RF with `n_features_in_ = 33`.
   - `cnn.pt`: PyTorch checkpoint for `CausalECGNet`.

### 5.2 Critical Data Findings and Parity / Calibration Decisions
1. **Absence of Model Input Arrays in NPZ**:
   - `predictions.npz` stores labels, record IDs, beat numbers, predictions, and output probabilities. It does **not** store input feature matrices ($X$) or raw waveforms.
   - **Resolution for Parity Testing**: Check a Heartbeat inference will be tested for parity against the verified representative beat fixtures stored in `error_analysis.json` and committed test fixtures rather than full DS2 replay.
2. **Absence of DS1 Validation Probabilities**:
   - `predictions.npz` stores validation predicted labels (`pred_rf_validation`, `pred_cnn_validation`), but **not** probability matrices (`proba_validation`).
   - **Resolution for Temperature Scaling & Calibration**: In accordance with Section 6.2, runtime will never access raw data. We document this in Phase 0 and establish a dedicated committed reference stats configuration: `dashboard_web/backend/reference_stats.json`. Temperature scaling will use baseline $T = 1.0$ (or reference-fitted values if raw data is supplied offline via `scripts/build_reference.py`).
3. **Absence of Raw MIT-BIH at Runtime**:
   - `data/mitdb/` is absent from the repository (raw data is external).
   - **Resolution for Thresholds**: In accordance with Section 6.4, if DS1 validation risk scores cannot be computed dynamically from raw data, the system will use the designated provisional thresholds ($L_1 = 25$, $L_2 = 60$) and explicitly label all outputs as "provisional thresholds".
4. **Class Ordering Mismatch in Scikit-Learn**:
   - `rf.classes_` is `['F', 'N', 'Q', 'S', 'V']` (alphabetical order).
   - The canonical AAMI order is `['N', 'S', 'V', 'F', 'Q']`.
   - `proba_rf` raw columns are ordered by `['F', 'N', 'Q', 'S', 'V']`.
   - **Resolution**: The backend inference service must map `proba_rf` columns explicitly to `['N', 'S', 'V', 'F', 'Q']` using `[rf.classes_.tolist().index(c) for c in ['N', 'S', 'V', 'F', 'Q']]`.

---

## 6. Pipeline Logic and Model Specifications

### 6.1 Phase 2 (Offline / Delayed)
- **Sampling Rate:** $f_s = 360\text{ Hz}$.
- **Window:** $R - 90$ to $R + 109$ inclusive (200 samples total, length = `PRE(90) + POST(110)`).
- **R-Peak Index:** Sample 90 (0-indexed).
- **Normalization:** Per-window z-score:
  $$\hat{x} = \frac{x - \mu}{\sigma + 10^{-8}} \quad (\text{float32})$$
- **Feature Extraction (RF):** Exactly 34 features in this exact order:
  1. `rr_prev`: interval between preceding valid heartbeat and current beat (samples).
  2. `rr_next`: interval between current beat and next valid heartbeat (samples).
  3. `rr_prev_ratio`: `rr_prev / max(rr_local, 1e-8)`.
  4. `rr_next_ratio`: `rr_next / max(rr_local, 1e-8)`.
  5. 30 waveform samples taken at `np.linspace(0, 199, 30).round().astype(int)`.
- **Local RR Definition (`rr_local`):** Mean of up to two preceding and two following valid intervals: `intervals[max(0, i-2) : min(len, i+2)]`.
- **CNN Architecture (`ECGNet`):**
  - Input: `(batch_size, 1, 200)` float32 normalized waveform.
  - Layer 1: Conv1D(1 $\to$ 32, kernel=9, pad=4) + BatchNorm1D(32) + ReLU + MaxPool1D(2)
  - Layer 2: Conv1D(32 $\to$ 64, kernel=7, pad=3) + BatchNorm1D(64) + ReLU + MaxPool1D(2)
  - Layer 3: Conv1D(64 $\to$ 128, kernel=5, pad=2) + BatchNorm1D(128) + ReLU + AdaptiveAvgPool1D(1)
  - Head: Flatten + Dropout(0.35) + Linear(128 $\to$ 5)
  - Output: 5 logits mapped to `['N', 'S', 'V', 'F', 'Q']`.

### 6.2 Phase 4 (Causal-at-R)
- **Window:** $R - 199$ to $R$ inclusive (200 samples total).
- **R-Peak Index:** Sample 199 (0-indexed).
- **Feature Extraction (RF):** Exactly 33 features:
  1. `rr_prev`
  2. `rr_local` (mean of up to 4 preceding intervals only)
  3. `rr_prev / max(rr_local, 1e-8)`
  4. 30 evenly spaced waveform samples.
- **CNN Architecture (`CausalECGNet`):** Same convolutional structure as `ECGNet`, taking causal 200-sample window.

---

## 7. Documentation & Specification Reconciliation

### 7.1 SRS PDF Conflict
- **The Conflict:**
  - The older Semester 5 SRS documentation describes a preliminary binary classification scheme (Normal vs. Abnormal), 34 features designed for a 180-sample window, a 4-screen user interface, and explicitly states that 5-class AAMI rhythm categorization is "out of scope".
  - The project code, approved Phase 2 artifacts, Phase 4 causal comparisons, and current ML handover specify an authoritative **5-class AAMI rhythm classification system** (`N`, `S`, `V`, `F`, `Q`) evaluated on DS1 and DS2 partitions across 45,673 test beats, with RF (34 features, 200 samples) and 1D-CNN.
- **Reconciliation Decision:**
  - The 5-class AAMI design is authoritative.
  - The preliminary binary specification in the legacy SRS is deprecated.

### 7.2 Scope Extension & Documentation Updates Required

| Documentation Artifact | Section / Requirement ID | Legacy Description | Required Updated Specification |
|---|---|---|---|
| **SRS** | **FR-07 (Classification)** | Binary classification (Normal vs Abnormal). | Multi-class classification outputting probability distribution across all 5 AAMI classes (`N, S, V, F, Q`). |
| **SRS** | **FR-08 (Model Comparison)** | Single model metric display. | Dual-split model comparison (DS1 Validation vs. DS2 Test) across RF, CNN, Majority baseline, and RR-only Logistic Regression with confusion matrix and per-class metrics. |
| **SRS** | **FR-09 (Causal Comparison)** | Not specified. | Offline (Phase 2) vs Causal-at-R (Phase 4) delta evaluation with support differences and feature timing disclosures. |
| **SRS** | **FR-10 (Test Predictions)** | Raw data table view. | Filterable prediction inspector over 45,673 test rows by model, true class, and record ID with 1,000-row pagination and zero-state stability. |
| **SRS** | **FR-11 (Check a Heartbeat - NEW)** | Out of scope / not present. | Interactive heartbeat analyzer accepting pasted waveform or pre-segmented CSV, computing explicit waveform metrics (HR, PI, CPR, QRS width, area asymmetry, quality score), calibrated probabilities, and 3-level risk categorization (LOW, MODERATE, HIGH). |
| **SRS** | **UC-02 (Explore Predictions)** | View summary charts. | Filter and inspect individual test predictions and model classification errors. |
| **SRS** | **UC-03 (Inspect Causal Delta)** | Not present. | Review differences between offline/delayed predictions and causal-at-R predictions. |
| **SRS** | **UC-04 (Analyze Custom Beat)** | Not present. | Enter beat values or load sample beat, receive 5-class calibrated probability, waveform analysis, and 3-level risk categorization. |
| **SDD** | **Section 3 (Architecture)** | Monolithic Streamlit application. | Decoupled client-server architecture: FastAPI backend REST API (`dashboard_web/backend/`) and React TypeScript SPA (`dashboard_web/frontend/`). |
| **SDD** | **Section 4 (Signal Processing & Risk Engine)** | Outdated feature extractor. | Pure NumPy/SciPy signal analysis module + configurable Risk Engine (`risk_config.json`). |
| **Wireframes** | **All views** | 4 legacy screens. | 6 dedicated views: Overview, Model Comparison, Offline vs Causal, Test Predictions, Check a Heartbeat, Method & Limitations. |
| **Test Cases** | **TC-16 to TC-24** | Binary accuracy tests. | Updated for 5-class precision, recall, macro-F1, confusion matrix, and split verification. |

### 7.3 New Proposed Test Cases (TC-25 to TC-35)
- **TC-25:** Phase 2 test count verification (exactly 45,673 beats).
- **TC-26:** Phase 4 test count verification (exactly 45,693 beats).
- **TC-27:** Minority class zero-recall verification (RF misses all 7 Q and 387 F; CNN misses all 7 Q).
- **TC-28:** Filter zero-match resilience (True Q + Record 100 yields 0 rows, UI remains responsive).
- **TC-29:** Signal Quality boundary test ($Q < 0.5$ triggers INCONCLUSIVE QUALITY status).
- **TC-30:** Waveform metric mathematical verification (HR, PI, CPR, QRS half-amplitude width, area asymmetry against synthetic waveforms).
- **TC-31:** Risk Score mathematical monotonicity (increasing $p_V$ strictly does not decrease Risk Score $R$).
- **TC-32:** Risk Level boundary test (exact behavior at $L_1 = 25$ and $L_2 = 60$).
- **TC-33:** Input validation robustness (rejection of NaN, Inf, non-numeric strings, wrong window lengths).
- **TC-34:** Multi-beat sequence burden calculation (ectopic burden, RMSSD, pNN50).
- **TC-35:** Missing artifact graceful degradation (missing Phase 2 halts app with full error; missing `comparison.json` isolates failure to View 3).

---

## 8. System Architecture Confirmation

```
+-----------------------------------------------------------------------------------------+
|                                    REACT FRONTEND                                       |
|  - Framework: React 18+ / Vite / TypeScript                                             |
|  - Styling: Design Tokens (tokens.css, Cream Theme #FAF3E0)                             |
|  - Visualization: Recharts (Confusion Matrix, Waveform + Markers, Class Distributions)  |
|  - Views (6): Overview, Models, Causal, Predictions, Check Beat, Method                |
+-----------------------------------------------------------------------------------------+
                                             |
                                      REST JSON APIs
                                             |
+-----------------------------------------------------------------------------------------+
|                                   FASTAPI BACKEND                                       |
|  - Framework: FastAPI / Uvicorn (Stateless, No DB, No Input Logging)                   |
|  - In-Memory Artifact Store: Phase 2 & 4 results.json, comparison.json, predictions.npz|
|  - Inference Service: Loads RF (joblib) & CNN (PyTorch) once on CPU                     |
|  - Signal Processing Engine: SciPy/NumPy signal quality, QRS width, asymmetry, HR, PI   |
|  - Risk Engine: risk_config.json, provisional thresholds L1=25, L2=60                   |
+-----------------------------------------------------------------------------------------+
```

### 8.1 Confirmed API Endpoints
- `GET /api/health`: Health status and loaded model/artifact availability.
- `GET /api/phase2/summary`: DS2 metrics, split sizes, class counts, minority class warnings.
- `GET /api/phase2/models/{model}`: Detailed per-class precision, recall, F1, support, and confusion matrix.
- `GET /api/phase4/comparison`: Standalone Phase 4 metrics and Phase 4 vs. Phase 2 comparison table.
- `GET /api/phase2/predictions`: Filterable predictions endpoint (`model`, `true_class`, `record_id`, `offset`, `limit`).
- `GET /api/samples`: Pre-configured sample beats (Normal and Abnormal beats from `error_analysis.json`).
- `POST /api/analyze`: Check a Heartbeat inference endpoint executing preprocessing, model prediction, signal quality calculation, waveform metrics, and 3-level risk score.

---

## 9. Deviations, Open Questions, and Proposed Defaults
1. **Ambiguity 1 (DS1 Validation Probabilities):** Not saved in `predictions.npz`.
   - *Proposed Default:* Use committed `reference_stats.json` with temperature $T = 1.0$ and provisional thresholds ($L_1 = 25$, $L_2 = 60$), labeled as provisional in UI and reports.
2. **Ambiguity 2 (Model Class Ordering in RF):** `rf.classes_` is alphabetical (`['F', 'N', 'Q', 'S', 'V']`), differing from `LABELS` (`['N', 'S', 'V', 'F', 'Q']`).
   - *Proposed Default:* Explicit index re-mapping array applied in `InferenceService` to guarantee consistent AAMI probability order across both RF and CNN.
3. **Ambiguity 3 (Sample Beat Loader Source):** Whether sample beats come from raw test records or fixtures.
   - *Proposed Default:* Sample normal and abnormal beats will be sourced directly from the verified 200-sample normalized waveforms in `artifacts/phase2_corrected/error_analysis/error_analysis.json` and committed in `dashboard_web/backend/sample_beats.json`.

---

## 10. Regression Gate Checklist (Phase 0)

| Check Description | Expected | Observed | Pass / Fail |
|---|---|---|---|
| Working checkout diff against `661c91b` | Clean / 0 differences | 0 differences | **PASS** |
| Existing pytest test suite | 29 passed | 29 passed, 34 subtests | **PASS** |
| Phase 2 DS2 test beat count | 45,673 | 45,673 | **PASS** |
| Phase 2 RF Macro-F1 / Accuracy | 0.3860 / 94.44% | 0.3860 / 94.44% | **PASS** |
| Phase 2 CNN Macro-F1 / Accuracy | 0.2855 / 73.35% | 0.2855 / 73.35% | **PASS** |
| Phase 4 DS2 test beat count | 45,693 | 45,693 | **PASS** |
| Phase 4 RF Macro-F1 / CNN Macro-F1 | 0.3784 / 0.3460 | 0.3784 / 0.3460 | **PASS** |
| Zero recall on Q (both models) and F (RF) | Verified | Recall 0.0000 | **PASS** |
| True class Q filter test (Record 100) | Exactly 0 matches | 0 matches | **PASS** |
| Documentation & SRS reconciliation | Complete | Documented in report | **PASS** |

**Phase 0 Status: PASS**
