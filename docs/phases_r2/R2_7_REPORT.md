# Phase R2-7 Report: Recommendation Engine & Symptom Escalation

## 1. Summary of Work Performed
1. **Rule Definition Table (`dashboard_web/backend/app/recommendations.json`)**:
   - Structured JSON configuration defining four deterministic triage tiers:
     - `ROUTINE` (low urgency: regular checkups)
     - `ELECTIVE_CLINICAL_REVIEW` (moderate urgency: 1-2 weeks consultation / Holter)
     - `URGENT_EVALUATION` (high urgency: same-day / next-day evaluation)
     - `EMERGENCY` (critical urgency: immediate 911 / Emergency Department)
   - Configured clinical thresholds:
     - Ventricular burden $\ge 10\%$ $\rightarrow$ `URGENT_EVALUATION`
     - Supraventricular burden $\ge 5\%$ $\rightarrow$ `ELECTIVE_CLINICAL_REVIEW`
     - Severe bradycardia $< 45\text{ BPM}$ or tachycardia $> 130\text{ BPM}$ $\rightarrow$ `URGENT_EVALUATION`
     - Cardiac pauses $> 2.0\text{ s}$ $\rightarrow$ `URGENT_EVALUATION`
   - Configured red-flag symptom checklist:
     - `chest_pain`, `syncope`, `severe_dyspnea` escalate immediately to `EMERGENCY`.
     - `palpitations` escalate to `ELECTIVE_CLINICAL_REVIEW`.
   - Included transparent technical notes covering model blind spots ($F$ 13.0% recall, $Q$ 0.0% recall) and degraded signal quality warnings ($Q < 0.70$).

2. **Deterministic Recommendation Engine (`dashboard_web/backend/app/recommendation_engine.py`)**:
   - `RecommendationEngine.evaluate(rhythm_summary, symptoms, signal_quality)` executes deterministic rules.
   - Evaluates base risk from detected cardiac cycles.
   - Escalates triage tier based on ectopic burden, pauses, and heart rate extremes.
   - Applies symptom escalation when checklist items are reported.
   - **Crucial Invariant Preserved**: Symptom checklist escalation alters triage advice and clinical urgency, but **NEVER modifies the objective mathematical risk score $R$** or class prediction probabilities.
   - Appends mandatory non-diagnostic academic disclaimer to every response.

3. **API Endpoint Integration (`dashboard_web/backend/app/routers/ecg.py`)**:
   - Updated `POST /api/ecg/analyze` to return a baseline recommendation in `recommendation`.
   - Added endpoint `POST /api/ecg/recommendations` accepting `RecommendationRequest` to dynamically re-evaluate triage when patient symptoms are toggled in the UI.

4. **Automated Test Suite (`dashboard_web/backend/tests/test_recommendations.py`)**:
   - 10/10 automated tests passing across all triage tiers, burden thresholds, symptom escalation rules, signal quality notices, and endpoint serialization.

---

## 2. Verification Commands & Outputs

### A. Dedicated Test Suite
Command: `pytest dashboard_web/backend/tests/test_recommendations.py -v`
Output:
```text
dashboard_web/backend/tests/test_recommendations.py::test_recommendation_routine_normal PASSED [ 10%]
dashboard_web/backend/tests/test_recommendations.py::test_recommendation_high_risk_beat_escalation PASSED [ 20%]
dashboard_web/backend/tests/test_recommendations.py::test_recommendation_high_v_burden_escalation PASSED [ 30%]
dashboard_web/backend/tests/test_recommendations.py::test_recommendation_pauses_escalation PASSED [ 40%]
dashboard_web/backend/tests/test_recommendations.py::test_recommendation_severe_brady_and_tachy PASSED [ 50%]
dashboard_web/backend/tests/test_recommendations.py::test_symptom_escalation_red_flags PASSED [ 60%]
dashboard_web/backend/tests/test_recommendations.py::test_symptom_palpitations_non_red_flag PASSED [ 70%]
dashboard_web/backend/tests/test_recommendations.py::test_model_score_r_unmodified_by_symptoms PASSED [ 80%]
dashboard_web/backend/tests/test_recommendations.py::test_technical_notes_on_low_signal_quality PASSED [ 90%]
dashboard_web/backend/tests/test_recommendations.py::test_api_recommendations_endpoint PASSED [100%]
======================== 10 passed, 1 warning in 1.74s =========================
```

---

## 3. Acceptance Criteria Checklist
| Criterion | Status | Notes |
| :--- | :--- | :--- |
| `recommendations.json` & `recommendation_engine.py` created | PASS | Deterministic rule tables and evaluation logic |
| Four triage tiers supported | PASS | ROUTINE, ELECTIVE_CLINICAL_REVIEW, URGENT_EVALUATION, EMERGENCY |
| Red-flag symptoms escalate to EMERGENCY | PASS | Verified for chest pain, syncope, and severe dyspnea |
| Objective risk score $R$ strictly unmodified | PASS | Invariant tested and verified |
| Degraded signal quality warnings ($Q < 0.70$) | PASS | Verified in technical notes |
| Endpoint `POST /api/ecg/recommendations` operational | PASS | Responds with 200 OK and structured schema |
| Full regression gate passes green | PASS | Verified in Step 5 |
