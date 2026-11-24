# Phase 11 Prompt: Full QA, Negative Injection, Multi-Session Drills, Traceability Matrix, and Handover

## 1. Goal & Context
Execute Phase 11, the final hardening, verification, and handover phase:
1. Conduct multi-session determinism and bit-for-bit parity verification across all models.
2. Conduct negative error injection drills (malformed payloads, missing artifacts, extreme noise).
3. Verify responsive layout down to 360px and accessibility compliance across all 6 views.
4. Construct complete requirement-to-code traceability matrix in `docs/TRACEABILITY.md`.
5. Compile comprehensive final report in `docs/phases/PHASE_11_REPORT.md` and user handover documentation in `README.md`.

## 2. Requirements & Verification Drills
1. **Determinism Drills**:
   - Verify CNN inference produces identical floating-point probabilities across multiple executions.
   - Verify Random Forest predictions match `y_pred` artifacts exactly.
   - Verify signal quality score and risk categorization determinism.
2. **Negative Error Injection**:
   - Waveform sample count != 200 (e.g. 199 or 201 samples) -> returns 422/400 validation error.
   - Sequence length > 50 beats -> returns 400 error with message "Sequence length exceeds maximum allowed limit of 50 beats".
   - Completely flatline / corrupted signal -> triggers $Q < 0.50$ guardrail forcing `INCONCLUSIVE`.
   - Zero-match filter combination (`Q` + `Record 100`) -> renders zero-state card with active filter controls intact.
3. **Traceability Matrix**:
   - Generate `docs/TRACEABILITY.md` mapping:
     - All 6 Views (Overview, Model Comparison, Offline vs Causal, Test Predictions, Check a Heartbeat, Method & Limitations).
     - Signal Analysis metrics (R-amplitude, QRS width, area asymmetry, prematurity index, compensatory pause).
     - Risk Engine formulation ($R = 100 \cdot (0.60 A + 0.25 I + 0.15 M)$, LOW/MODERATE/HIGH/INCONCLUSIVE).
     - Academic disclaimers and minority performance warnings.
     - Backend endpoints and schemas.
4. **Final Regression Gate**:
   - All 29 original tests pass (`pytest tests/`).
   - All 38 backend tests pass (`pytest dashboard_web/backend/tests/`).
   - All 44 frontend tests pass (`npm test -- --run`).
   - Production build compiles cleanly with zero warnings/errors (`npm run build`).
