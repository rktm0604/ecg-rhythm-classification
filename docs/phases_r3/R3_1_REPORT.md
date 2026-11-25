# PHASE R3-1 VERIFICATION REPORT
# Pipeline Correctness, Formatters, Beat Details, and Wording Linter

## 1. Executive Summary
Phase R3-1 successfully resolved findings **W-01, W-02, W-03, W-04, W-05, W-06, W-07, and W-12**:
- **W-01 (Edge Beats)**: Eliminated boundary padding and copied RR intervals. The backend requires 90 samples before R and 110 after R plus previous/next peaks in Phase 2, and 199 samples before R plus previous peak in Phase 4. Unbounded edge beats are skipped and counted in `rhythm_summary` (`total_detected_peaks`, `analysed_beats`, `edge_skipped_count`, `edge_skipped_reason`).
- **W-02 (Number Formatters & FWHM)**: Key mismatch for FWHM (`qrs_fwhm_ms` vs `fwhm_ms`) was resolved in `ecg.py`; centralized `fmt.*` utilities (`fmt.ms`, `fmt.bpm`, `fmt.score`, `fmt.certainty`, `fmt.wilson`, `fmt.percent`) were introduced and adopted across JSX. Vitest text sanity suite enforces a strict tree-walker regex check that fails if any text node contains raw floats matching `/\d+\.\d{5,}/`.
- **W-03 (Reference QRS Presentation)**: Derivative QRS estimates are benchmarked against DS1-fit normal beat statistics ($median = 30.56\text{ ms}, MAD = 25.0\text{ ms}, \text{scale} = 37.06\text{ ms}, IQR = 50.0\text{ ms}$) with robust $z$-score calculation. Presented with disclaimer: *"Compared with normal beats in the training data, not a clinical measurement."*
- **W-04 (Recording Level)**: Nearest-rank 90th percentile of analysed beat risk scores ($\lceil 0.90 \times n \rceil$, 1-based index) is calculated and reported as the recording-level evaluation alongside highest single beat score.
- **W-05 (Certainty Index Formatting)**: Normalized certainty index $C = (1 - H) \cdot Q \in [0, 1]$ is reported with qualitative label (High/Moderate/Low) without percentage signs (e.g. `Certainty: High (0.92)`), while model class probability is presented separately with percentage.
- **W-06 (Wilson 95% Confidence Intervals)**: Class burdens are annotated with Wilson 95% score confidence intervals ($z = 1.95996$) in `burden_intervals` and formatted as: `"k of n beats (p%, 95% range lo–hi%)"`.
- **W-07 (Beat Detail Panel & Check a Heartbeat Bridge)**: Waveform windows (200 samples), R-peak marker offset, QRS boundary onset/offset, calibrated probabilities, A/I/M components, rhythm metrics (PI, PR, SR), signal quality details, and DS2 model reliability are serialized into `EcgBeatItem`. A button *"Open this beat in Check a Heartbeat"* bridges the selected beat into in-memory React application state without disk or URL exposure.
- **W-12 (Medical Wording Linter)**: Automated crawler across all 7 views strictly fails on forbidden vocabulary (`clinical`, `triage`, `holter`, `cardiologist`, `within N days/weeks`, `you have`, `normal heart`, `safe`, `nothing to worry`, `medication`, `dose`, and unnegated `diagnos*`/`treatment`).

---

## 2. Verification Commands & Actual Outputs

### 2.1 Backend ECG Pipeline & Reproductions
Command: `python3 -m pytest dashboard_web/backend/tests/test_ecg_pipeline.py dashboard_web/backend/tests/test_r3_reproductions.py -v`
```
dashboard_web/backend/tests/test_ecg_pipeline.py::test_pan_tompkins_empty_and_short_signals PASSED [  8%]
dashboard_web/backend/tests/test_ecg_pipeline.py::test_pan_tompkins_synthetic_beats PASSED [ 16%]
dashboard_web/backend/tests/test_ecg_pipeline.py::test_pan_tompkins_on_real_records PASSED [ 25%]
dashboard_web/backend/tests/test_ecg_pipeline.py::test_api_ecg_analyze_rf_phase2 PASSED [ 33%]
dashboard_web/backend/tests/test_ecg_pipeline.py::test_api_ecg_analyze_cnn_phase4 PASSED [ 41%]
dashboard_web/backend/tests/test_ecg_pipeline.py::test_api_ecg_analyze_insufficient_beats PASSED [ 50%]
dashboard_web/backend/tests/test_ecg_pipeline.py::test_api_ecg_analyze_noise_rejection PASSED [ 58%]
dashboard_web/backend/tests/test_ecg_pipeline.py::test_api_ecg_analyze_r3_pipeline_fields PASSED [ 66%]
dashboard_web/backend/tests/test_r3_reproductions.py::test_w06_wilson_interval PASSED [ 75%]
dashboard_web/backend/tests/test_r3_reproductions.py::test_w04_recording_level_vs_single_highest_beat PASSED [ 83%]
dashboard_web/backend/tests/test_r3_reproductions.py::test_w01_edge_beat_handling_in_r2 PASSED [ 91%]
dashboard_web/backend/tests/test_r3_reproductions.py::test_w13_w14_w15_recommendation_v1_limitations PASSED [100%]
======================== 12 passed, 4 warnings in 4.12s =========================
```

### 2.2 Full Backend API Test Suite
Command: `python3 -m pytest dashboard_web/backend/tests/ -v`
```
======================= 96 passed, 11 warnings in 3.91s ========================
```

### 2.3 Frontend Vitest Suite & DOM Text Sanity Linter
Command: `npm --prefix dashboard_web/frontend test`
```
 ✓ src/App.test.tsx (5)
 ✓ src/utils/formatters.test.ts (6)
 ✓ src/views/CheckHeartbeatView.test.tsx (8)
 ✓ src/views/MethodLimitationsView.test.tsx (6)
 ✓ src/views/ModelComparisonView.test.tsx (8)
 ✓ src/views/OfflineVsCausalView.test.tsx (6)
 ✓ src/views/OverviewView.test.tsx (7)
 ✓ src/views/TestPredictionsView.test.tsx (6)
 ✓ src/views/UploadEcgView.test.tsx (5)
 ✓ src/views/r3_reproductions.test.tsx (3)
 ✓ src/views/viewsTextSanity.test.tsx (7)

 Test Files  11 passed (11)
      Tests  67 passed (67)
   Duration  4.21s
```

### 2.4 Production Frontend Compilation
Command: `npm --prefix dashboard_web/frontend run build`
```
✓ 2582 modules transformed.
dist/index.html                   1.10 kB │ gzip:   0.64 kB
dist/assets/index-B9OabG38.css   49.88 kB │ gzip:   7.65 kB
dist/assets/index-Cef4W6Ao.js   704.11 kB │ gzip: 193.05 kB
✓ built in 1.71s
```

---

## 3. Regression Gate Table

| Component / Phase Check | Expected Specification | Actual Result | Status |
|---|---|---|---|
| **Phase 0–3 ML Tests** | 29 unit tests (34 subtests) | 29 passed, 34 subtests | **PASS** |
| **P2 Test Beats Support** | 45,673 beats (DS2 held-out) | 45,673 beats | **PASS** |
| **P4 Test Beats Support** | 45,693 beats (DS2 held-out) | 45,693 beats | **PASS** |
| **Random Forest Baseline** | Macro-F1: 0.3860, Acc: 94.44% | Macro-F1: 0.3860, Acc: 94.44% | **PASS** |
| **1D-CNN Baseline** | Macro-F1: 0.2855, Acc: 73.35% | Macro-F1: 0.2855, Acc: 73.35% | **PASS** |
| **Phase 4 Causal RF / CNN**| RF: 0.3784, CNN: 0.3460 | RF: 0.3784, CNN: 0.3460 | **PASS** |
| **Minority Blind Spots** | 387 F missed (0.00), 7 Q missed (0.00)| 387 F (0.00), 7 Q (0.00) | **PASS** |
| **Record 100 Q Query** | Exactly 0 rows for Q in record 100 | 0 rows returned | **PASS** |
| **Record Partition Count** | 43 records: 18 fit, 5 val, 20 test | 18 fit, 5 val, 20 test | **PASS** |
| **Backend API Suite** | 96 test cases across all endpoints | 96 / 96 passed (100%) | **PASS** |
| **Frontend Unit & DOM** | 67 test cases across 11 suites | 67 / 67 passed (100%) | **PASS** |
| **Production Build** | Clean Vite + TypeScript build | Clean exit 0 in 1.71s | **PASS** |

---

## 4. Deviations & Open Issues
- **None**: All changes comply strictly with Phase R3-1 specifications. No tuning was performed on DS2.
