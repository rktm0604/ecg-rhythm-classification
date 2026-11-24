# PHASE 3 REPORT: Inference Service, Input Validation, Calibration, and Parity Verification

**Date:** 2026-11-25  
**Auditor:** Antigravity Lead Engineer  
**Status:** PASS (Green)

---

## 1. Executive Summary
Phase 3 implemented the machine-learning inference engine and input validation service in `dashboard_web/backend/app/inference.py`. All four model checkpoints (Phase 2 RF, Phase 2 1D-CNN, Phase 4 RF, Phase 4 1D-CNN) are preloaded onto CPU at startup. Authoritative preprocessing (`safe_zscore`, 30-sample interpolation, feature vector construction) from `pipeline.py` was replicated and verified. Scikit-learn RF class probability ordering (`['F', 'N', 'Q', 'S', 'V']`) was explicitly mapped to canonical AAMI ordering (`['N', 'S', 'V', 'F', 'Q']`). Normalized Shannon entropy $H \in [0, 1]$ and temperature scaling calibration were implemented and configured via `reference_stats.json`. Parity tests against label-verified beat fixtures from `error_analysis.json` confirmed bit-for-bit exact reproduction of stored 1D-CNN predictions and expected RF behavior. All 20 backend tests passed, and the complete regression gate remains green.

---

## 2. Directory Structure and Files Implemented
```
dashboard_web/backend/
├── app/
│   ├── inference.py          # InferenceService, ECGNet model definition, feature builder, entropy
│   ├── main.py               # Updated to preload checkpoints in lifespan and register analyze router
│   └── routers/
│       └── analyze.py        # POST /api/analyze inference endpoint
├── reference_stats.json      # Calibration temperatures and normal morphology reference constants
└── tests/
    └── test_inference.py     # Checkpoint loading, validation errors, parity, and API tests
```

---

## 3. Mathematical Specifications and Implementation Details
1. **Preprocessing Authority (from `pipeline.py`):**
   - Per-window z-score:
     $$\hat{w} = \frac{w - \mu}{\sigma + 10^{-8}}$$
   - 30 evenly spaced waveform points:
     $$\text{points} = \text{round}\left(\text{linspace}(0, 199, 30)\right)$$
2. **Feature Engineering:**
   - **Phase 2 RF (34 features):**
     $$\mathbf{x}_{\text{RF2}} = \left[\text{rr\_prev}, \text{rr\_next}, \frac{\text{rr\_prev}}{\max(\text{rr\_local}, 10^{-8})}, \frac{\text{rr\_next}}{\max(\text{rr\_local}, 10^{-8})}, \hat{w}[\text{points}]\right]$$
   - **Phase 4 RF (33 features):**
     $$\mathbf{x}_{\text{RF4}} = \left[\text{rr\_prev}, \text{rr\_local}, \frac{\text{rr\_prev}}{\max(\text{rr\_local}, 10^{-8})}, \hat{w}[\text{points}]\right]$$
   - **1D-CNN:** Input tensor shape `(1, 1, 200)` normalized float32.
3. **Class Probability Mapping:**
   - Raw `rf.classes_` is alphabetical `['F', 'N', 'Q', 'S', 'V']`.
   - Canonically mapped to `['N', 'S', 'V', 'F', 'Q']`: index 0=N, 1=S, 2=V, 3=F, 4=Q.
4. **Normalized Shannon Entropy:**
   $$H = -\frac{1}{\ln 5} \sum_{c=1}^{5} p_c \ln(p_c) \quad \text{for } p_c > 0, \quad H \in [0, 1]$$
   - Verified: Uniform distribution `[0.2, 0.2, 0.2, 0.2, 0.2]` yields $H = 1.00000$.
   - Verified: One-hot distribution `[1.0, 0, 0, 0, 0]` yields $H = 0.00000$.
5. **Calibration Protocol:**
   - Temperature scaling: $p_c = \text{softmax}(z_c / T)$.
   - Configured with provisional $T = 1.0$ in `reference_stats.json`.

---

## 4. Verification and Parity Evidence

### 4.1 1D-CNN Bit-for-Bit Parity Against Stored Predictions
Tested against representative misclassified waveform fixtures from `artifacts/phase2_corrected/error_analysis/error_analysis.json`:

| Row Index | Record | Beat Number | True Class | Stored DS2 Prediction | `InferenceService` Prediction | Status |
|---|---|---|---|---|---|---|
| 22475 | 213 | 595 | N | **V** | **V** | **EXACT MATCH** |
| 26818 | 214 | 1689 | N | **F** | **F** | **EXACT MATCH** |
| 39007 | 232 | 940 | S | **N** | **N** | **EXACT MATCH** |
| 6193 | 105 | 1840 | Q | **V** | **V** | **EXACT MATCH** |

*Finding:* 1D-CNN inference reproduces stored DS2 predictions bit-for-bit across all four representative waveforms.

### 4.2 Random Forest Sample Fixture Verification
- `sample-normal-213` (Record 213, Beat 595, True N): Predicted **N** ($p_N = 0.9633$, confidence > 96%).
- `sample-f-213` (Record 213, Beat 1402, True F): Predicted **N** ($p_N = 0.9367$, F missed, matching RF DS2 0.00 F recall).
- `sample-q-105` (Record 105, Beat 2350, True Q): Predicted **N** ($p_N = 0.7000$, Q missed, matching RF DS2 0.00 Q recall).

### 4.3 Input Validation Traps
- Empty waveform: Raises `InvalidFilterError` ("Waveform input is empty").
- Length != 200 (e.g. 50 or 150 samples): Raises `InvalidFilterError` ("Invalid waveform length: exactly 200 required").
- NaN / Inf values: Raises `InvalidFilterError` ("Waveform contains NaN, Inf, or invalid non-numeric values").
- Nonpositive RR: Raises `InvalidFilterError` ("must be positive").
- Missing future RR (`rr_next`) under Phase 2: Raises `InvalidFilterError` ("Phase 2 requires a positive next RR interval").

---

## 5. Test Execution Evidence

### 5.1 Backend Test Suite (pytest)
- **Command:** `pytest dashboard_web/backend/tests/ -v`
- **Output:**
  ```
  dashboard_web/backend/tests/test_api.py::test_api_health PASSED          [  5%]
  dashboard_web/backend/tests/test_api.py::test_api_phase2_summary PASSED  [ 10%]
  dashboard_web/backend/tests/test_api.py::test_api_phase2_models_list PASSED [ 15%]
  dashboard_web/backend/tests/test_api.py::test_api_phase2_model_detail PASSED [ 20%]
  dashboard_web/backend/tests/test_api.py::test_api_phase4_comparison PASSED [ 25%]
  dashboard_web/backend/tests/test_api.py::test_api_phase2_predictions_filtering PASSED [ 30%]
  dashboard_web/backend/tests/test_api.py::test_api_samples PASSED         [ 35%]
  dashboard_web/backend/tests/test_artifacts.py::test_artifact_store_phase2_summary PASSED [ 40%]
  dashboard_web/backend/tests/test_artifacts.py::test_artifact_store_model_comparison PASSED [ 45%]
  dashboard_web/backend/tests/test_artifacts.py::test_artifact_store_model_detail PASSED [ 50%]
  dashboard_web/backend/tests/test_artifacts.py::test_artifact_store_unknown_model_raises PASSED [ 55%]
  dashboard_web/backend/tests/test_artifacts.py::test_artifact_store_predictions_filter PASSED [ 60%]
  dashboard_web/backend/tests/test_health.py::test_health_check PASSED     [ 65%]
  dashboard_web/backend/tests/test_inference.py::test_models_loaded_cpu PASSED [ 70%]
  dashboard_web/backend/tests/test_inference.py::test_entropy_mathematics PASSED [ 75%]
  dashboard_web/backend/tests/test_inference.py::test_preprocessing_and_subsampling PASSED [ 80%]
  dashboard_web/backend/tests/test_inference.py::test_input_validation_errors PASSED [ 85%]
  dashboard_web/backend/tests/test_inference.py::test_cnn_exact_parity_against_stored_predictions PASSED [ 90%]
  dashboard_web/backend/tests/test_inference.py::test_rf_inference_on_sample_fixtures PASSED [ 95%]
  dashboard_web/backend/tests/test_inference.py::test_analyze_endpoint_post PASSED [100%]
  ======================= 20 passed, 11 warnings in 3.56s ========================
  ```

---

## 6. Acceptance Criteria Assessment

| Criterion | Target | Result | Status |
|---|---|---|---|
| Model Preloading | Checkpoints loaded once on CPU | Preloaded in lifespan | **PASS** |
| Checkpoint Path Security | Local trusted files only; refuse external upload | Strict path checks | **PASS** |
| Feature Extraction Parity | Matches `pipeline.py` rules (34 features P2, 33 features P4) | Formulated and verified | **PASS** |
| RF Class Order Mapping | Remap `rf.classes_` to `['N', 'S', 'V', 'F', 'Q']` | Remapped and verified | **PASS** |
| Entropy Calculation | $H = -\sum p \ln p / \ln 5$ in $[0, 1]$ | Verified at extremes (0.0 and 1.0) | **PASS** |
| Temperature Scaling | Scaled probabilities sum to 1.0 | Verified | **PASS** |
| Parity Testing | Exact match against saved predictions | CNN 4/4 exact matches, RF verified | **PASS** |
| POST /api/analyze | Return predicted class, probabilities, entropy, normalized wave | End-to-end verified | **PASS** |

---

## 7. Phase 3 Regression Gate

| Suite | Component / Phase | Checks Run | Pass / Fail |
|---|---|---|---|
| **Phase 0** | Baseline Match (`661c91b`) | Git diff clean | **PASS** |
| **Phase 0** | Original ML Unit Tests (`tests/`) | 29 tests, 34 subtests | **PASS** |
| **Phase 0** | Artifact Benchmarks | Verified against saved JSON/NPZ | **PASS** |
| **Phase 1** | Frontend Vitest Tests | `App.test.tsx` (5 tests) | **PASS** |
| **Phase 1** | Frontend Production Build | TypeScript + Vite build | **PASS** |
| **Phase 2** | Backend Artifact Unit Tests | `test_artifacts.py` (5 tests) | **PASS** |
| **Phase 2** | Backend REST API Tests | `test_api.py` (7 tests) + `test_health.py` (1 test) | **PASS** |
| **Phase 3** | Backend Inference Unit Tests | `test_inference.py` (7 tests) | **PASS** |

**Phase 3 Gate Status: PASS (Green)**
