# PHASE R3-2 SPECIFICATION & PROMPT
# Recommendation Engine v2: Server-Side, Deterministic, Rule-Based Engine

## 1. Objectives & Scope
Phase R3-2 implements **Recommendation Engine v2** as defined in Section 2 of the Revision 3 Master Prompt:
1. Replaces the legacy triage engine and hardcoded clinical instructions (`ELECTIVE_CLINICAL_REVIEW`, `URGENT_EVALUATION`, "within 1-2 weeks", "cardiologist", "Holter") with an auditable, deterministic, rule-based screening engine.
2. Creates `recommendation_rules.json` (thresholds, logic definitions, ladder steps) and `strings.en.json` (ICU MessageFormat strings).
3. Exposes:
   - `POST /api/recommend` receiving `{summary: RhythmSummary, symptoms: {urgent: string[], nonurgent: string[]}}`
   - Updates `/api/ecg/analyze` to return v2 recommendation output directly.
4. Evaluates 5 exclusive Tiers (**T0, T1, T2, T3, T4**) and an independent 5-step Suggested-Next-Step Ladder (**0..4**).
5. Implements urgent and non-urgent symptom cards that escalate the ladder step without altering the objective model risk score $R$ or beat text.
6. Returns an auditable `rule_trace` detailing every rule evaluated, expression, concrete values, and pass/fail status.
7. Guarantees number parity: every number inside any generated text matches the value in the `numbers` dictionary.

---

## 2. Definitions & Mathematical Rules

### 2.1 Beat & Recording Classifications
- **Analysable Beat**: A detected beat that is not skipped at the signal boundary and not dropped.
- **Quality-OK Beat**: A beat with signal quality $Q \ge 0.50$.
- **Recording Quality**: $\text{median}(Q_i)$ across all analysable beats.
- **Flagged Beat**: A beat satisfying ALL of the following:
  $$\text{predicted\_class} \neq \text{"N"} \quad\land\quad \text{risk\_level} \in \{\text{"MODERATE"}, \text{"HIGH"}\} \quad\land\quad Q_i \ge 0.50$$
- $n$: count of analysable beats.
- $k$: count of flagged beats.
- $high\_k$: count of flagged beats with $\text{risk\_level} == \text{"HIGH"}$.
- $not\_quality\_ok\_count$: count of analysable beats with $Q_i < 0.50$.
- $\text{not\_quality\_ok\_pct} = (not\_quality\_ok\_count / n) \times 100$.
- Wilson 95% Confidence Interval for $k / n$:
  $$z = 1.959963984540054$$
  $$\tilde{p} = \frac{k + z^2 / (2n)}{1 + z^2 / n}$$
  $$\text{spread} = \frac{z \sqrt{\frac{k(n-k)}{n^2} + \frac{z^2}{4n^2}}}{1 + z^2 / n}$$
  $$lo = \max(0.0, \tilde{p} - \text{spread}), \quad hi = \min(1.0, \tilde{p} + \text{spread})$$
  $lo\_pct = lo \times 100, \quad hi\_pct = hi \times 100, \quad pct = (k / n) \times 100$.

### 2.2 Tier Evaluation Order (First Match Wins)
1. **T0 (Inconclusive)**:
   - Condition: $\text{recording\_quality} < 0.50 \lor n < 5 \lor \frac{not\_quality\_ok\_count}{n} > 0.40$
   - Base Next Step: **0** ("Record again")
2. **T1 (None flagged)**:
   - Condition: $k == 0$
   - Base Next Step: **1** ("Keep your report")
3. **T4 (Many flagged)**:
   - Condition: $k \ge 3 \land lo \ge 0.10$
   - Base Next Step: **3** ("Contact a doctor soon")
4. **T3 (Several or high)**:
   - Condition: $k \ge 2 \lor (k == 1 \land high\_k == 1)$
   - Base Next Step: **2** ("Share it with a doctor")
5. **T2 (One flagged)**:
   - Condition: $k == 1 \land high\_k == 0$
   - Base Next Step: **1** ("Keep your report")

### 2.3 Suggested-Next-Step Ladder (0..4)
- **Step 0**: "Record again"
- **Step 1**: "Keep your report"
- **Step 2**: "Share it with a doctor"
- **Step 3**: "Contact a doctor soon"
- **Step 4**: "Get urgent medical care"

**Symptom Escalation Rules**:
- Any urgent symptom reported $\implies \text{symptom\_step} = 4$.
- Any non-urgent symptom reported (and no urgent symptoms) $\implies \text{symptom\_step} = 2$.
- No symptoms reported $\implies \text{symptom\_step} = 0$.
- Final Step:
  $$\text{next\_step} = \max(\text{tier\_step}, \text{symptom\_step})$$
- Urgent Flag: `urgent = (next_step == 4)`.

---

## 3. Exact Symptoms & Text Content

### 3.1 Symptoms Definition
- **Urgent Symptoms**:
  - `chest_pain`: "Chest pain, pressure or tightness"
  - `fainting`: "Fainting or nearly fainting"
  - `severe_breathless`: "Severe shortness of breath"
  - `sudden_weakness`: "Sudden weakness, confusion or trouble speaking"
- **Non-Urgent Symptoms**:
  - `palpitations`: "Pounding, racing or skipping heartbeat"
  - `dizziness`: "Dizziness or light-headedness"
  - `tiredness`: "Unusual tiredness"

### 3.2 Exact Texts (Grade 8 Plain Language)
- **T0**:
  - Title: "We could not get a reliable reading"
  - Body: "The recording was too noisy or too short for a trustworthy result, so no level is shown. Reason: {reason}."
  - Bullets:
    - "Sit still and relax; do not talk."
    - "Keep electrodes or contacts dry and firmly attached."
    - "Record at least 30 seconds, with the same lead placement each time."
- **T1**:
  - Title: "No beats were flagged"
  - Body: "None of the {n} beats we could check was flagged by the model."
  - Bullets:
    - "Keep this reading if you are tracking your heart over time."
    - "If you feel unwell, do not wait for an app: speak to a doctor."
- **T2**:
  - Title: "One beat was flagged"
  - Body: "The model flagged 1 of {n} beats ({pct}%, 95% range {lo}% to {hi}%). A single flagged beat can happen in healthy hearts, or it can be noise."
  - Bullets:
    - "Look at the flagged beat on the trace to see whether the wave shape looks clean."
    - "Keep this reading to see whether it happens again."
- **T3**:
  - Title: "Several beats were flagged"
  - Body: "The model flagged {k} of {n} beats ({pct}%, 95% range {lo}% to {hi}%). {high_phrase}."
  - Bullets:
    - "Show this trace to a healthcare professional."
    - "Take note of what you were doing when you recorded it."
- **T4**:
  - Title: "Many beats were flagged"
  - Body: "The model flagged {k} of {n} beats ({pct}%, 95% range {lo}% to {hi}%). More than 1 in 10 beats were flagged."
  - Bullets:
    - "Contact a doctor or healthcare clinic soon to discuss this reading."
    - "Take this report or exported data with you."
- **Symptom Card (Urgent)**:
  - Title: "Your symptoms come first"
  - Body: "You reported {symptom_list}. Any reading from this app is secondary to how you feel."
  - Bullets:
    - "Seek urgent medical attention now."
    - "Do not drive yourself to hospital if you feel faint or breathless."
- **Symptom Card (Non-Urgent)**:
  - Title: "Mention your symptoms"
  - Body: "You reported {symptom_list}."
  - Bullets:
    - "Tell your doctor about these symptoms and when they happen."
- **Section "What this analysis cannot tell you"**:
  1. "It checks only the single lead you recorded; it cannot see the whole heart."
  2. "It cannot detect heart attacks, blocked arteries or structural heart disease."
  3. "The model was trained on 43 recordings from 1975-1979 and has known blind spots: on our test set it missed all fusion and unclassifiable beats."
  4. "A normal reading does not guarantee your heart is healthy."
- **Plain Language Class Gloss**:
  - N: "Normal-pattern beat"
  - S: "Early beat from the upper heart chambers (atria)"
  - V: "Early or wide beat from the lower heart chambers (ventricles)"
  - F: "Beat combining normal and ventricular signals"
  - Q: "Beat the model could not classify"

---

## 4. Files to Create and Modify

| File | Role |
|---|---|
| `dashboard_web/backend/recommendation_rules.json` | Tier thresholds, step definitions, symptom mappings |
| `dashboard_web/frontend/src/i18n/strings.en.json` | String catalog in ICU MessageFormat |
| `dashboard_web/backend/strings.en.json` | Backend symlink/copy of string catalog |
| `dashboard_web/backend/app/recommendation_engine.py` | Complete rewrite to Recommendation Engine v2 |
| `dashboard_web/backend/app/schemas.py` | Update `RecommendationResponse` and `RecommendationRequest` |
| `dashboard_web/backend/app/routers/ecg.py` | Endpoint `POST /api/recommend` and integrate v2 in `/analyze` |
| `dashboard_web/backend/tests/test_recommendations.py` | Comprehensive test suite for all tiers, ladder steps, and rule traces |
| `dashboard_web/frontend/src/views/UploadEcgView.tsx` | Connect Step 5 to v2 recommendation engine |
| `docs/phases_r3/R3_2_REPORT.md` | Verification report |

---

## 5. Verification Commands
- `python3 -m pytest dashboard_web/backend/tests/test_recommendations.py -v`
- `python3 -m pytest dashboard_web/backend/tests/ -v`
- `npm --prefix dashboard_web/frontend test`
- `npm --prefix dashboard_web/frontend run build`
- `python3 scripts/verify_r2_final.py`
