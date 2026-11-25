# Software Requirements Specification (SRS) Delta — Revision 3

## 1. Purpose
This document specifies all requirements added or modified in **Revision 3 (Phases R3-0 through R3-7)** for the **Upload ECG (WAV)** pipeline and **Recommendation Engine v2**, superseding legacy Revision 2 clinical triage requirements.

---

## 2. Modified & New Functional Requirements

### 2.1 WAV Audio Intake & Signal Controls (`WAV-R3-*`)
- **REQ-WAV-R3-01 (Client-Side Pre-Flight Validation):** Browser-side RIFF WAV header parser (`wavParser.ts`) shall extract sample rate, channels, bit depth, and duration immediately upon file selection, rejecting unsupported formats, files > 10 MB, or durations outside 5.0–60.0 s before upload.
- **REQ-WAV-R3-02 (Signal Controls):** Step 2 shall provide interactive controls for channel selection (stereo/multi-channel), polarity inversion (`-1×`) with automatic inversion suggestion, and sample-rate (`fs`) override (`100..48000` Hz) with an active override warning.
- **REQ-WAV-R3-03 (Non-Diagnostic Demo Labels):** Pre-configured MIT-BIH demo recordings shall use neutral identifiers (`Demo: MIT-BIH Record 100 (10s excerpt)`, `200`, `213`) rather than diagnostic titles.

### 2.2 Pipeline Correctness & Edge-Beat Handling (`PIPE-R3-*`)
- **REQ-PIPE-R3-01 (No Padding / No RR Copying, W-01):** Beats lacking required window context (`R-90..R+109` + `rr_prev` + `rr_next` in Phase 2; `R-199..R` + `rr_prev` in Phase 4) shall be skipped and counted (`edge_skipped_count`, `edge_skipped_reason`), never zero-padded or assigned copied RR intervals.
- **REQ-PIPE-R3-02 (Recording-Level Percentile, W-04):** Recording risk level shall be computed as the nearest-rank 90th percentile (`ceil(0.90 * n)`) of beat risk scores, displayed alongside `"Highest single beat"`.
- **REQ-PIPE-R3-03 (Certainty vs Probability, W-05):** Certainty index $C = (1 - H) \cdot Q$ shall be formatted as a qualitative label + decimal (`0.00..1.00`, never `%`), distinct from calibrated class probability (`%`).
- **REQ-PIPE-R3-04 (Wilson Confidence Intervals, W-06):** Ectopic burdens and flagged beat shares shall display 95% Wilson score confidence intervals alongside exact counts (`"k of n beats (p%, 95% range lo–hi%)"`).
- **REQ-PIPE-R3-05 (Algorithm QRS Reference, W-03):** Estimated QRS width shall be presented with DS1-fit normal beat median/IQR and robust z-score, accompanied by `"Compared with normal beats in the training data, not a clinical measurement."`.

### 2.3 R-Peak Editor & `ecgSession` State Machine (`EDIT-R3-*`)
- **REQ-EDIT-R3-01 (Interactive Editor, W-09):** Step 3 shall use `EcgViewer` (canvas waveform + non-scaled 5px screen-radius SVG markers + HTML labels), supporting zoom/pan/fit, Add Peak (`A`, ±40 ms local extremum snap), Remove (`Delete`), Undo/Redo/Reset, suspicious-interval jump chips (`< 0.5×` or `> 1.8×` median RR), and keyboard navigation.
- **REQ-EDIT-R3-02 (Re-Analysis on Edited Peaks):** Editing peaks shall mark results stale (`"Peaks changed. Re-run the analysis"`) and re-run `POST /api/ecg/analyze` with `custom_peaks`.
- **REQ-EDIT-R3-03 (Session Lifecycle):** Typed reducer `ecgSession` shall manage `idle..results/error` states, clear downstream state on file replacement, synchronize URL hash (`#upload/step-1..5`) and `document.title`, and show `"Your file is not stored, so please add it again."` upon reload of steps 2–5.

### 2.4 Recommendation Engine v2 (`REC-R3-*`)
- **REQ-REC-R3-01 (Deterministic 5-Tier Rules):** Server-side `RecommendationEngine` (`recommendation_rules.json`, `strings.en.json`) shall evaluate **T0** (Inconclusive), **T1** (None flagged), **T4** (Many flagged: `k >= 3 and lo >= 0.10`), **T3** (Several or high: `k >= 2 or (k == 1 and high_k == 1)`), and **T2** (One flagged: `k == 1 and high_k == 0`) in strict first-match-wins order.
- **REQ-REC-R3-02 (Suggested-Next-Step Ladder & Symptom Escalation):** Independent 5-step ladder (`0: Record again` .. `4: Get urgent medical care`) computed as `max(tier_step, symptom_step)`. Symptoms shall never alter beat risk scores or beat card text.
- **REQ-REC-R3-03 (Number Parity & Vocabulary Compliance):** Every number inside generated recommendation text shall match `numbers`, and all outputs shall pass W-12 forbidden medical vocabulary checks (`cardiologist`, `Holter`, `within N days/weeks`, `triage`, `clinical`, unnegated `diagnosis`).

---

## 3. New Verification Test Suites
- `dashboard_web/backend/tests/test_r3_reproductions.py` (W-01, W-04, W-06, W-13..W-15)
- `dashboard_web/backend/tests/test_recommendations.py` (T0–T4, symptom ladder, number parity, W-12 lint, determinism)
- `dashboard_web/backend/tests/test_r3_edge_cases.py` (60s recording, 0/1/3 peaks, T0+urgent, full symptom matrix)
- `dashboard_web/frontend/src/components/shared/shared.test.tsx` (16 shared components & keyboard accessibility)
- `dashboard_web/frontend/src/utils/wavParser.test.ts` & `src/state/ecgSession.test.ts`
- `scripts/check_contrast.mjs` & `scripts/verify_r3_qa.py`
