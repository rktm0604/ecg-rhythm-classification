# Phase R2-7 Prompt: Recommendation Engine & Symptom Escalation

## 1. Goal & Context
Phase R2-7 builds the **Deterministic Recommendation Engine** for the ECG analysis pipeline.
It provides rule-based clinical screening guidance, technical recording notes, and patient symptom escalation.

Key Principles:
1. **Rule-Based & Deterministic**: Recommendations are generated from pre-defined, auditable decision tables stored in `dashboard_web/backend/app/recommendations.json`.
2. **Four Triage Tiers**:
   - `ROUTINE`: Low risk rhythm, normal heart rate (50-100 BPM), ectopic burden < 1%, no pauses, no symptoms.
   - `ELECTIVE_CLINICAL_REVIEW`: Moderate risk rhythm, mild tachy/bradycardia, ectopic burden 1-10%, isolated pauses (< 2.5s), or mild palpitations without red-flag symptoms.
   - `URGENT_EVALUATION`: High risk rhythm, ventricular burden >= 10%, pauses >= 2.5s, or severe brady/tachycardia (< 45 or > 130 BPM).
   - `EMERGENCY`: Any red-flag symptom reported (chest pain, syncope/fainting, severe dyspnea) immediately escalates triage to EMERGENCY regardless of numeric rhythm score $R$.
3. **Strict Separation of Model Risk $R$ and Symptom Escalation**:
   Symptoms escalate the clinical recommendation tier and urgency instructions, but **NEVER** alter the objective machine learning risk score $R$ or class probabilities.
4. **Persistent Academic Disclaimer**:
   Every response includes a non-diagnostic statement emphasizing that the software is an academic prototype and not a certified medical device.

---

## 2. Technical Requirements

### A. Rule Definition File (`dashboard_web/backend/app/recommendations.json`)
Defines structured guidance for each triage tier, burden thresholds, symptom escalation rules, and technical advice.

### B. Recommendation Engine Module (`dashboard_web/backend/app/recommendation_engine.py`)
Class `RecommendationEngine`:
- Method `evaluate(rhythm_summary: dict, symptoms: list[str] = None, signal_quality: float = None) -> dict[str, Any]`
- Evaluates:
  1. Base tier from `rhythm_summary["max_risk_level"]` and ectopic burdens ($V \ge 10\%$, $S \ge 10\%$).
  2. Heart rate rules (bradycardia $< 50\text{ BPM}$, severe bradycardia $< 45\text{ BPM}$, tachycardia $> 100\text{ BPM}$, severe tachycardia $> 130\text{ BPM}$).
  3. Pause rules (pauses $> 2.0\text{ s}$ trigger elective review; pauses $\ge 2.5\text{ s}$ trigger urgent evaluation).
  4. Red-flag symptoms checklist:
     - `"chest_pain"`: "Chest pain, pressure, or tightness"
     - `"syncope"`: "Fainting (syncope) or sudden loss of consciousness"
     - `"severe_dyspnea"`: "Severe shortness of breath at rest"
     - `"palpitations"`: "Noticeable racing, pounding, or fluttering heartbeat"
     If any of `"chest_pain"`, `"syncope"`, or `"severe_dyspnea"` are checked: triage escalates to `"EMERGENCY"` with emergency escalation instructions.
  5. Technical notes:
     - Signal quality warnings if $Q < 0.70$.
     - Test set recall limitations for rare classes ($F$ recall 13.0%, $Q$ recall 0.0%).

### C. Schemas in `dashboard_web/backend/app/schemas.py`
Add:
- `RecommendationRequest`:
  - `rhythm_summary: RhythmSummary`
  - `symptoms: list[str] = []`
  - `signal_quality: Optional[float] = None`
- `RecommendationResponse`:
  - `triage_tier: str` (ROUTINE | ELECTIVE_CLINICAL_REVIEW | URGENT_EVALUATION | EMERGENCY)
  - `primary_action: str`
  - `clinical_rationale: list[str]`
  - `technical_notes: list[str]`
  - `symptom_escalation_applied: bool`
  - `symptoms_reported: list[str]`
  - `disclaimer: str`

### D. Router Integration
1. Endpoint `POST /api/ecg/recommendations` in `dashboard_web/backend/app/routers/ecg.py`.
2. Update `EcgAnalyzeResponse` to optionally include the default recommendation (without symptoms) so initial analysis has recommendations ready immediately.

### E. Unit and Integration Tests (`dashboard_web/backend/tests/test_recommendations.py`)
Test matrix:
- Normal rhythm, no symptoms $\rightarrow$ `ROUTINE`
- High ventricular burden ($V \ge 10\%$) $\rightarrow$ `URGENT_EVALUATION`
- Pause $\ge 2.5\text{ s}$ $\rightarrow$ `URGENT_EVALUATION`
- Severe bradycardia ($< 45\text{ BPM}$) $\rightarrow$ `URGENT_EVALUATION`
- Normal rhythm + Chest Pain $\rightarrow$ `EMERGENCY` with `symptom_escalation_applied == True`
- Normal rhythm + Syncope $\rightarrow$ `EMERGENCY`
- Normal rhythm + Palpitations only $\rightarrow$ `ELECTIVE_CLINICAL_REVIEW`
- Signal quality $< 0.60$ $\rightarrow$ technical warning included
- Verify numeric risk score $R$ remains unchanged during symptom escalation

---

## 3. Acceptance Criteria
1. `recommendations.json` and `recommendation_engine.py` implemented.
2. Endpoint `POST /api/ecg/recommendations` returns 200 with structured recommendation.
3. Symptom escalation tested and confirmed: red-flag symptoms escalate triage to EMERGENCY without modifying $R$.
4. All regression suites (`pytest tests/`, `pytest backend`, `vitest`, `vite build`) pass green.
