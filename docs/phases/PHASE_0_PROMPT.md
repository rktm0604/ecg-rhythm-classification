# PHASE 0 PROMPT: Audit and Reconcile

## 1. Goal
Perform a thorough, non-destructive audit and reconciliation of the ECG Rhythm Classification codebase, submission baseline, artifacts, pipeline logic, documentation, and academic SRS/SDD/test specification requirements prior to writing any new application code. The audit reconciles conflicts between the legacy binary-classification SRS documentation and the authoritative 5-class AAMI artifacts, defines the scope extensions for the academic dashboard, checks demo figures and artifact schemas, verifies test passes, and establishes the architecture and design decisions for subsequent phases.

## 2. Exact Files to Inspect and Audit
- Baseline & Git:
  - Commit `661c91b777c08963f2827b1b54f52c9d1da6eb1d`
  - Working tree state and commit history
- ML Core & Pipeline:
  - `pipeline.py`
  - `app.py` (legacy Streamlit application)
  - `dataset_audit.py`
  - `requirements.txt`
  - `tests/` (all 29 unit tests)
- Documentation & Specifications:
  - `docs/ml_final_handover.md`
  - `docs/phase2_compliance_audit.md`
  - `docs/phase2_error_analysis.md`
  - `docs/phase2_final_report.md`
  - `docs/phase2_rf_improvement.md`
  - Project SRS / SDD / Test Cases / Wireframes specifications referenced in project handovers
- Saved Artifacts:
  - `artifacts/phase2_corrected/results.json`
  - `artifacts/phase2_corrected/experiment_config.json`
  - `artifacts/phase2_corrected/predictions.npz`
  - `artifacts/phase2_corrected/random_forest.joblib`
  - `artifacts/phase2_corrected/cnn.pt`
  - `artifacts/phase4_causal/results.json`
  - `artifacts/phase4_causal/comparison.json`
  - `artifacts/phase4_causal/experiment_config.json`
  - `artifacts/phase4_causal/predictions.npz`

## 3. Exact Algorithms, Calculations, and Verification Rules
- **Demo Checks Verification**:
  - Phase 2 DS2 test count: exactly 45,673 beats.
  - Phase 2 Random Forest: macro-F1 = 0.3860, Accuracy = 94.44% (94.44099...).
  - Phase 2 1D CNN: macro-F1 = 0.2855, Accuracy = 73.35% (73.3518...).
  - Phase 4 DS2 test count: exactly 45,693 beats.
  - Phase 4 Random Forest: macro-F1 = 0.3784.
  - Phase 4 1D CNN: macro-F1 = 0.3460.
  - Phase 2 minority-class detection: Verify that both models achieved 0 recall on Q (all 7 missed); RF also achieved 0 recall on F (all 387 missed).
  - Test predictions filter simulation: Verify row count for true class Q is exactly 7 across all records; and 0 rows for record 100.
- **Artifact Schema Inventory**:
  - Load `results.json`, `experiment_config.json`, `comparison.json`, and `.npz` arrays.
  - Inspect `predictions.npz` keys: check whether feature arrays (`X_test`), beat metadata (`y_test`, `record_test`, `beat_number_test`, predictions), and DS1 validation predictions/probabilities exist in artifacts or if they only hold DS2 test predictions.
- **Pipeline and Checkpoint Compatibility**:
  - Window extraction: length, R-peak index, sample rate `fs = 360 Hz`.
  - Normalization: baseline subtraction and scaling definition.
  - RR feature definitions and feature order/counts for Phase 2 vs Phase 4.
  - Class order: exactly `['N', 'S', 'V', 'F', 'Q']`.
  - Checkpoint library versions recorded in `docs/ml_final_handover.md` vs runtime environment.
- **SRS Conflict & Scope Extension Analysis**:
  - Document the conflict between outdated SRS specifications (binary Normal/Abnormal, 34 features, 180 samples, 4 screens) and authoritative 5-class AAMI design.
  - Detail required updates to SRS functional requirements (FR-07 to FR-11), use cases (UC-02 to UC-04), SDD modules, wireframes, and test cases (TC-16 to TC-24).
  - Propose new test cases (TC-25 to TC-35) covering 5-class review views, calibration, signal quality, risk engine, and input validation.

## 4. Acceptance Criteria
1. Full git comparison against commit `661c91b` documented.
2. All existing tests (29 tests) executed and status reported.
3. Every numeric figure from Section 3 of the Master Prompt verified against artifact files with zero silent discrepancies.
4. Complete schema and array shape inventory for both Phase 2 and Phase 4 artifacts.
5. Authoritative pipeline rules extracted and tabulated from `pipeline.py`.
6. Thorough reconciliation of SRS/SDD/test documentation vs 5-class system and new "Check a Heartbeat" scope extension.
7. Architectural assessment for backend (FastAPI) and frontend (React + Vite + TypeScript) in `dashboard_web/`.
8. Complete audit report generated in `docs/phases/PHASE_0_REPORT.md`.
9. Regression gate passes cleanly.

## 5. Verification Steps
1. Run Python audit script to inspect all JSON and NPZ artifacts and compute exact metrics.
2. Execute existing test suite via pytest.
3. Verify git diff and commit log.
4. Compile findings into `docs/phases/PHASE_0_REPORT.md`.
