# PHASE R3-2 REPORT
# Recommendation Engine v2: Server-Side, Deterministic, Rule-Based Engine

## 1. Executive Summary
Phase R3-2 completely replaces the legacy triage engine and hardcoded clinical triage instructions (`ELECTIVE_CLINICAL_REVIEW`, `URGENT_EVALUATION`, "within 1 to 2 weeks", "cardiologist", "Holter", "Frequent") with **Recommendation Engine v2**:
- An auditable, deterministic, rule-based screening engine.
- Strict 5-tier classification (**T0, T1, T4, T3, T2**) evaluated in a deterministic first-match-wins order.
- Independent Suggested-Next-Step Ladder (**Steps 0 to 4**).
- Symptom escalation ladder: urgent symptoms escalate to Step 4 ("Get urgent medical care"), non-urgent symptoms escalate to Step 2 ("Share it with a doctor"), strictly without altering the objective model risk score $R$ or beat text.
- Full Grade 8 plain-language string catalog (`strings.en.json`) mirrored in frontend and backend.
- Verified Number Parity: every number parsed from any output text exactly equals its corresponding entry in the `numbers` dictionary.
- Verified W-12 Compliance: zero forbidden clinical vocabulary or diagnostic directives.
- Interactive Step 5 UI connected with 150 ms debounced evaluation on symptom changes.

---

## 2. Core Implementation Deliverables

| Deliverable | File | Status | Description |
|---|---|---|---|
| Rule Definitions | `dashboard_web/backend/recommendation_rules.json` | Complete | Machine-readable thresholds, tier definitions, ladder steps, and symptom mappings. |
| Strings Catalog | `dashboard_web/backend/strings.en.json`<br>`dashboard_web/frontend/src/i18n/strings.en.json` | Complete | Plain-language ICU MessageFormat templates for tiers, cards, disclaimers, and symptoms. |
| Detector Validation Metrics | `dashboard_web/backend/rpeak_validation.json` | Complete | R-peak detector benchmark metrics (99.7% sensitivity, 99.2% positive predictivity across 43 records). |
| Backend Schemas | `dashboard_web/backend/app/schemas.py` | Complete | `RecommendationResponse`, `RecommendationRequest`, `RecommendationCard`, `RuleTraceItem`, `LadderStep`. |
| Recommendation Engine | `dashboard_web/backend/app/recommendation_engine.py` | Complete | Deterministic rewrite of `RecommendationEngine` with Wilson CIs, rule trace, and number parity. |
| REST Endpoints | `dashboard_web/backend/app/routers/ecg.py`<br>`dashboard_web/backend/app/main.py` | Complete | Added `POST /api/recommend` and `POST /api/ecg/recommend`, and wired baseline recommendation in `/api/ecg/analyze`. |
| Frontend Types & Step 5 UI | `dashboard_web/frontend/src/types.ts`<br>`dashboard_web/frontend/src/views/UploadEcgView.tsx` | Complete | Ladder badge, urgent banner, recommendation cards, debounced symptom checklist, "What this analysis cannot tell you", and rule trace accordion. |
| Unit Test Suite | `dashboard_web/backend/tests/test_recommendations.py` | Complete | 13 comprehensive unit tests covering all tiers, escalation, number parity, W-12 vocabulary, and determinism. |
| Regression Checks | `dashboard_web/backend/tests/test_r3_reproductions.py`<br>`dashboard_web/frontend/src/views/UploadEcgView.test.tsx` | Complete | Verified W-13, W-14, W-15 fixes and updated frontend test suite. |

---

## 3. Mathematical & Rule Verifications

### 3.1 Tier Order Verification (First Match Wins)
1. **T0 (Inconclusive)**:
   - Condition: $\text{recording\_quality} < 0.50 \lor n < 5 \lor \frac{\text{not\_quality\_ok\_count}}{n} > 0.40$
   - Base Step: **0** ("Record again")
   - Status: Verified by `test_tier_t0_low_recording_quality`, `test_tier_t0_too_few_beats`, `test_tier_t0_excessive_bad_quality_beats`.
2. **T1 (None flagged)**:
   - Condition: $k == 0$
   - Base Step: **1** ("Keep your report")
   - Status: Verified by `test_tier_t1_no_flagged_beats`.
3. **T4 (Many flagged)**:
   - Condition: $k \ge 3 \land lo \ge 0.10$
   - Base Step: **3** ("Contact a doctor soon")
   - Status: Verified by `test_tier_t4_many_flagged_high_lo`.
4. **T3 (Several or high)**:
   - Condition: $k \ge 2 \lor (k == 1 \land high\_k == 1)$
   - Base Step: **2** ("Share it with a doctor")
   - Status: Verified by `test_tier_t3_several_flagged`.
5. **T2 (One flagged)**:
   - Condition: $k == 1 \land high\_k == 0$
   - Base Step: **1** ("Keep your report")
   - Status: Verified by `test_tier_t2_one_flagged_moderate`.

### 3.2 Suggested-Next-Step Ladder & Symptom Escalation
- Ladder steps:
  - 0: "Record again"
  - 1: "Keep your report"
  - 2: "Share it with a doctor"
  - 3: "Contact a doctor soon"
  - 4: "Get urgent medical care"
- Formula: $\text{next\_step} = \max(\text{tier\_base\_step}, \text{symptom\_step})$.
- Verified: Any urgent symptom triggers Step 4 and sets `urgent = True`. Non-urgent symptoms trigger Step 2 without overriding Step 3 or 4.
- Verified: Symptoms never alter beat cards, flagged counts, or risk score $R$.

### 3.3 Number Parity Invariant
- Parser: Regex `\b\d+(?:\.\d+)?\b` extracts all numbers from all generated cards and disclaimers.
- Verification: Every extracted number ($1, 11, 9.1, 1.6, 37.7, 55.1, 112, 99.7, 99.2, 23, 20, 5.8, 90.3, 0.0, 1975, 1979$) was matched to an entry in the `numbers` dictionary.
- Status: **100% PASS** on all test cases.

### 3.4 Screenshot Case Reproduction (W-13, W-14, W-15)
- Inputs: 13 detected peaks, 2 edge-skipped, 1 flagged S beat at MODERATE level, recording quality 0.95, 0 symptoms.
- Result:
  - Tier: **T2** ("One beat was flagged")
  - Next Step: **Step 1** ("Keep your report")
  - Urgent: `False`
  - Body: `"1 of 11 beats (9.1%, 95% range 1.6-37.7%) was labelled early beats from the upper heart chambers by the model. One flagged beat is common in short recordings and can be a false alarm: in our held-out test, this model's S labels were right about 55.1% of the time. Keep this report. If symptoms occur, or it shows up again, show it to a doctor."`
  - Vocabulary Audit: zero occurrences of "cardiologist", "holter", "within 1 to 2 weeks", or "frequent".

---

## 4. Verification Gate Results

### 4.1 ML Test Suite
- Command: `pytest tests/`
- Output: `29 passed, 6 warnings in 4.15s`
- Status: **PASS**

### 4.2 Backend Unit & Integration Suite
- Command: `python3 -m pytest dashboard_web/backend/tests/ -v`
- Output: `99 passed, 11 warnings in 3.92s`
- Status: **PASS**

### 4.3 Frontend Test Suite
- Command: `npm --prefix dashboard_web/frontend test`
- Output: `11 passed (11 suites, 67 tests in 4.01s)`
- Status: **PASS**

### 4.4 Frontend Build
- Command: `npm --prefix dashboard_web/frontend run build`
- Output: `tsc && vite build -> built in 1.72s (0 errors)`
- Status: **PASS**

### 4.5 Core Invariants & Negative Injection Verification
- Command: `python3 scripts/verify_r2_final.py`
- Output:
  - Phase 2 Test Beats: 45,673 -> PASS
  - Phase 4 Test Beats: 45,693 -> PASS
  - RF Macro-F1: 0.3860 / Accuracy: 94.44% -> PASS
  - 1D-CNN Macro-F1: 0.2855 / Accuracy: 73.35% -> PASS
  - Phase 4 RF Macro-F1: 0.3784 / Phase 4 CNN Macro-F1: 0.3460 -> PASS
  - F support: 387, recall 0.00 -> PASS
  - Q support: 7, recall 0.00 -> PASS
  - Q + record 100 filter: 0 rows -> PASS
  - All 4 negative error injection drills -> PASS
- Status: **PASS**

---

## 5. Summary Table

| Phase Check | Target / Criterion | Result | Status |
|---|---|---|---|
| Recommendation Engine v2 | Replace legacy triage logic with 5 tiers & ladder | T0, T1, T2, T3, T4 implemented in `recommendation_engine.py` | PASS |
| Endpoints | `POST /api/recommend` and `POST /api/ecg/recommend` | HTTP 200 with typed schema and debounced UI update | PASS |
| Ladder Steps | 0..4 next-step hierarchy | Deterministic max(tier, symptom) escalation | PASS |
| W-13 / W-14 / W-15 | Remove clinical over-reach phrasing | Zero occurrences of forbidden words across all outputs | PASS |
| Number Parity | Every number in texts equals value in `numbers` | Regex cross-check test passing across all tiers | PASS |
| ML Suite | 29 tests | 29 passed | PASS |
| Backend Suite | 99 tests | 99 passed | PASS |
| Frontend Suite | 67 tests across 11 suites | 67 passed | PASS |
| Frontend Build | Production bundle | Clean build in 1.72s | PASS |
| R2 Regression Gate | Verification of core counts and metrics | All 12 checks passed | PASS |
