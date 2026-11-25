# Phase R2-9 Prompt: Final Regression Gate, Negative Error Injection & Handover

## 1. Goal & Context
Phase R2-9 serves as the comprehensive final verification, negative error injection audit, and project handover for **Revision 2**.
All 22 Change Requests (CR-01 through CR-22), the new stateless **"Upload ECG (WAV)" pipeline** (decode, 360 Hz polyphase resampling, heuristic ECG-likeness gate, Pan-Tompkins detector, multi-beat inference), and the **Deterministic Recommendation Engine** with symptom escalation are validated end-to-end.

---

## 2. Technical Requirements

### A. Full Regression Gate
Re-execute all test suites and compile production builds across the repository:
1. **Machine Learning Baseline Tests**: `pytest tests/` (29 tests, 34 subtests)
2. **Backend API Test Suite**: `pytest dashboard_web/backend/tests/` (91 tests)
3. **Frontend Vitest Suite**: `npm --prefix dashboard_web/frontend test -- --run` (64 tests across 10 test suites)
4. **Frontend Production Build**: `npm --prefix dashboard_web/frontend run build` (`tsc && vite build`)

### B. Demo Numbers & Core Invariant Verification
Programmatically verify:
1. **Test Population Count**: Exactly 45,673 test beats in Phase 2; 45,693 test beats in Phase 4 (+20 beats documented with causal shift explanation).
2. **Model Metrics (DS2 Held-Out)**:
   - Random Forest: Macro-F1 = 0.3860, Accuracy = 94.44%
   - 1D-CNN: Macro-F1 = 0.2855, Accuracy = 73.35%
   - Phase 4 Causal: RF = 0.3784, CNN = 0.3460
3. **Minority Class Performance**:
   - RF missed exactly 7 Q beats and 387 F beats (0.00 recall).
   - Q + record 100 filter yields exactly 0 rows with UI controls remain active.
4. **Harmonized Records**: Exactly 43 MIT-BIH recordings (18 fit, 5 val, 20 test).

### C. Negative Error Injection Drills
Verify robust application resilience across 5 failure modes:
1. **Oversized File Intake**: Upload $> 10\text{ MB}$ WAV file $\rightarrow$ HTTP 413 `FILE_TOO_LARGE`.
2. **Corrupt / Non-WAV Audio**: Upload non-WAV / corrupted header file $\rightarrow$ HTTP 400 `INVALID_WAV_HEADER`.
3. **Invalid Duration**: Upload $< 5.0\text{ s}$ or $> 60.0\text{ s}$ audio $\rightarrow$ HTTP 400 `DURATION_TOO_SHORT` / `DURATION_TOO_LONG`.
4. **Non-ECG Audio Gate**: Upload speech / white noise / 1 kHz sine tone $\rightarrow$ HTTP 422 `SIGNAL_NOT_ECG`.
5. **Insufficient Cardiac Cycles**: Upload flat / 1-beat signal $\rightarrow$ HTTP 422 `Insufficient cardiac cycles`.

---

## 3. Acceptance Criteria
1. Full table of PASS/FAIL per phase covering Phases 0-11 and Phases R2-0 through R2-9.
2. All 5 error injection drills pass with exact specified status codes.
3. Zero regressions across the entire codebase.
4. Final documentation report compiled in `docs/phases_r2/R2_9_REPORT.md`.
