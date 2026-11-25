# Phase R2-0 Prompt: Audit, Reproduction, and Decisions

## 1. Goal & Context
Phase R2-0 initiates **Revision 2** of the ECG Rhythm Classification academic web application (`dashboard_web/`).
Revision 2 addresses 22 identified Change Requests (CR-01 through CR-22) spanning display/UX refinements, mathematical and logic corrections, and introduces two major functional extensions:
1. **Upload ECG (WAV) Pipeline**: Decoding, validation, resampling, heuristic ECG-likeness gate, Pan-Tompkins R-peak detector, and per-beat AAMI classification with multi-component risk scoring.
2. **Recommendation Engine**: Rule-based, deterministic clinical and recording recommendations based on risk tier, signal quality, blind spots, and an optional symptom checklist.

In Phase R2-0, we:
1. Re-run and verify all existing regression gates (Phases 0-11).
2. Deeply audit domain artifacts: `pipeline.py`, `docs/ml_final_handover.md`, `experiment_config.json`, and the PhysioNet record lists (CR-12).
3. Evaluate audio decoding engine options for the WAV pipeline (evaluating `soundfile` vs `scipy.io.wavfile` vs `wave`).
4. Write failing tests / reproduction scripts for CR-01 through CR-22 and catalog them in `docs/CHANGE_REQUESTS.md`.
5. Frame Decisions D1 through D4 with concrete options and recommendations for user approval.

---

## 2. Requirements & Verification Steps

### A. Existing Gates Check
Execute all test suites from Phases 0-11:
- `pytest tests/` (29 baseline tests)
- `pytest dashboard_web/backend/tests/` (44 backend tests)
- `npm --prefix dashboard_web/frontend test -- --run` (44 vitest tests across 7 suites)
- `npm --prefix dashboard_web/frontend run build` (Vite production build)

### B. Record List and Partition Audit (CR-12)
- Inspect `pipeline.py`, `artifacts/phase2_corrected/experiment_config.json`, `docs/ml_final_handover.md`, and PhysioNet MIT-BIH database specifications.
- Reconcile record counts:
  - Total records evaluated: exactly 43 records ($18 + 5 + 20$).
  - Clarify the origin of "corrupted 204" in Overview text (MIT-BIH has records 200..234 with specific numbers, no 204 exists in PhysioNet MIT-BIH; record 202 shares subject with 201).
  - Clarify de Chazal et al. (2004) differences: standard de Chazal places record 121 in DS2 and 202 in DS1; our frozen experiment config places 121 in DS1 fit and excludes 202.
  - Paced records excluded: 102, 104, 107, 217.
- Establish clean, accurate wording: "patient-independent DS1/DS2-style split adapted from de Chazal et al. (2004)".

### C. Audio Decoder Evaluation
- Evaluate Python libraries for reading `.wav` files under the intake requirements (2.2):
  - RIFF/WAVE header validation, frame count validation (decompression bomb protection).
  - Encodings: PCM 8-bit unsigned, 16-bit, 24-bit, 32-bit, float32, float64, `WAVE_FORMAT_EXTENSIBLE`, chunks preceding data (e.g., `LIST`).
  - Compare `soundfile` (backed by `libsndfile`), `scipy.io.wavfile`, and Python's standard `wave`.
  - Select and justify the optimal decoder.

### D. Reproduction & Failing Tests for CR-01..CR-22
Write reproduction tests in `dashboard_web/backend/tests/test_cr_reproductions.py` and frontend test checks:
- Verify and capture the current observed behavior for each CR.
- Specify the required behavior and acceptance criteria.
- Produce `docs/CHANGE_REQUESTS.md` tracking all 22 CRs.

### E. Decisions D1-D4
Formulate decisions:
- **D1**: Risk weights for component $A$ and overall risk weights $(0.60 A + 0.25 I + 0.15 M)$.
- **D2**: WAV scope confirmation (ECG-as-audio only; phonocardiogram/heart sounds rejected).
- **D3**: Symptom checklist integration (escalates recommendation tier only; does not alter $R$).
- **D4**: Navigation and routing nomenclature for the WAV pipeline.

---

## 3. Output Artifacts
- `docs/phases_r2/R2_0_PROMPT.md`
- `docs/CHANGE_REQUESTS.md`
- `docs/phases_r2/R2_0_REPORT.md`
- Regression test runner output
