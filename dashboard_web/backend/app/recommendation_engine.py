"""
Deterministic Recommendation Engine for ECG Rhythm Screening.

Evaluates multi-beat rhythm summaries, ectopic burdens, hemodynamic markers (pauses, HR),
signal quality, and an optional patient symptom checklist to produce auditable clinical
screening guidance across four triage tiers (ROUTINE, ELECTIVE_CLINICAL_REVIEW,
URGENT_EVALUATION, EMERGENCY).

Red-flag symptoms (chest pain, syncope, severe dyspnea) immediately escalate triage to
EMERGENCY while strictly leaving the objective model risk score R unmodified.
"""

import json
from pathlib import Path
from typing import Any, List, Optional

CONFIG_FILE = Path(__file__).resolve().parent / "recommendations.json"


class RecommendationEngine:
    def __init__(self, config_path: Path = CONFIG_FILE):
        with open(config_path, "r", encoding="utf-8") as f:
            self.config = json.load(f)
        self.tiers = self.config["triage_tiers"]
        self.symptoms_def = self.config["symptoms_definition"]
        self.rules = self.config["clinical_rules"]
        self.blindspots = self.config["technical_blindspots"]
        self.disclaimer = self.config["disclaimer"]

    def evaluate(
        self,
        rhythm_summary: dict[str, Any],
        symptoms: Optional[List[str]] = None,
        signal_quality: Optional[float] = None,
    ) -> dict[str, Any]:
        """Evaluates rhythm metrics and symptoms to determine triage tier and guidance.

        Parameters
        ----------
        rhythm_summary : dict[str, Any]
            Rhythm metrics containing max_risk_level, mean_hr_bpm, burden_percentages, pause_count.
        symptoms : list[str], optional
            Reported symptoms from checklist (e.g. ['chest_pain', 'palpitations']).
        signal_quality : float, optional
            Estimated signal quality metric (0.0 to 1.0).

        Returns
        -------
        dict[str, Any]
            Structured recommendation response.
        """
        symptoms_list = symptoms or []
        rationale: List[str] = []
        technical_notes: List[str] = []

        # Tier ranking for comparisons
        tier_rank = {
            "ROUTINE": 1,
            "ELECTIVE_CLINICAL_REVIEW": 2,
            "URGENT_EVALUATION": 3,
            "EMERGENCY": 4,
        }
        current_tier = "ROUTINE"

        # 1. Base tier from max risk level
        max_risk = rhythm_summary.get("max_risk_level", "LOW")
        if max_risk == "HIGH":
            current_tier = "URGENT_EVALUATION"
            rationale.append("High-risk cardiac cycles detected during rhythm screening.")
        elif max_risk == "MODERATE":
            current_tier = "ELECTIVE_CLINICAL_REVIEW"
            rationale.append("Moderate-risk cardiac cycles detected during rhythm screening.")
        else:
            rationale.append("Underlying rhythm demonstrates predominantly low-risk morphology.")

        # 2. Ectopic Burdens
        burdens = rhythm_summary.get("burden_percentages", {})
        v_burden = float(burdens.get("V", 0.0))
        s_burden = float(burdens.get("S", 0.0))
        f_burden = float(burdens.get("F", 0.0))

        if v_burden >= self.rules["v_burden_urgent_pct"]:
            if tier_rank["URGENT_EVALUATION"] > tier_rank[current_tier]:
                current_tier = "URGENT_EVALUATION"
            rationale.append(f"Elevated premature ventricular contraction (PVC) burden ({v_burden:.1f}% >= {self.rules['v_burden_urgent_pct']}%) warrants urgent cardiology evaluation.")
        elif v_burden >= self.rules["v_burden_moderate_pct"]:
            if tier_rank["ELECTIVE_CLINICAL_REVIEW"] > tier_rank[current_tier]:
                current_tier = "ELECTIVE_CLINICAL_REVIEW"
            rationale.append(f"Frequent premature ventricular complexes ({v_burden:.1f}% burden) suggest elective ambulatory Holter monitoring.")

        if s_burden >= self.rules["s_burden_moderate_pct"]:
            if tier_rank["ELECTIVE_CLINICAL_REVIEW"] > tier_rank[current_tier]:
                current_tier = "ELECTIVE_CLINICAL_REVIEW"
            rationale.append(f"Frequent premature atrial/supraventricular complexes ({s_burden:.1f}% burden) detected.")

        if f_burden > 0.0:
            technical_notes.append(self.blindspots["f_recall_warning"])

        # 3. Heart Rate Checks
        mean_hr = float(rhythm_summary.get("mean_hr_bpm", 72.0))
        if mean_hr < self.rules["bradycardia_severe_bpm"]:
            if tier_rank["URGENT_EVALUATION"] > tier_rank[current_tier]:
                current_tier = "URGENT_EVALUATION"
            rationale.append(f"Marked bradycardia (mean heart rate {mean_hr:.1f} bpm < {self.rules['bradycardia_severe_bpm']} bpm).")
        elif mean_hr < self.rules["bradycardia_mild_bpm"]:
            if tier_rank["ELECTIVE_CLINICAL_REVIEW"] > tier_rank[current_tier]:
                current_tier = "ELECTIVE_CLINICAL_REVIEW"
            rationale.append(f"Mild bradycardia (mean heart rate {mean_hr:.1f} bpm < {self.rules['bradycardia_mild_bpm']} bpm).")
        elif mean_hr > self.rules["tachycardia_severe_bpm"]:
            if tier_rank["URGENT_EVALUATION"] > tier_rank[current_tier]:
                current_tier = "URGENT_EVALUATION"
            rationale.append(f"Marked tachycardia (mean heart rate {mean_hr:.1f} bpm > {self.rules['tachycardia_severe_bpm']} bpm).")
        elif mean_hr > self.rules["tachycardia_mild_bpm"]:
            if tier_rank["ELECTIVE_CLINICAL_REVIEW"] > tier_rank[current_tier]:
                current_tier = "ELECTIVE_CLINICAL_REVIEW"
            rationale.append(f"Elevated resting heart rate (mean {mean_hr:.1f} bpm > {self.rules['tachycardia_mild_bpm']} bpm).")

        # 4. Pauses
        pause_count = int(rhythm_summary.get("pause_count", 0))
        if pause_count > 0:
            if tier_rank["URGENT_EVALUATION"] > tier_rank[current_tier]:
                current_tier = "URGENT_EVALUATION"
            rationale.append(f"{pause_count} prolonged cardiac pause(s) (> 2.0s) identified.")

        # 5. Symptom Escalation
        symptom_escalation_applied = False
        reported_labels: List[str] = []

        for sym in symptoms_list:
            clean_sym = sym.strip().lower()
            if clean_sym in self.symptoms_def:
                sym_meta = self.symptoms_def[clean_sym]
                reported_labels.append(sym_meta["label"])
                target_tier = sym_meta["triage_escalation"]

                if tier_rank[target_tier] > tier_rank[current_tier]:
                    current_tier = target_tier
                    symptom_escalation_applied = True

                if sym_meta["is_red_flag"]:
                    symptom_escalation_applied = True
                    current_tier = "EMERGENCY"
                    rationale.insert(0, f"RED-FLAG SYMPTOM: {sym_meta['label']}. {sym_meta['rationale']}")
                else:
                    rationale.append(f"Reported symptom: {sym_meta['label']}. {sym_meta['rationale']}")

        # 6. Technical Notes
        if signal_quality is not None and signal_quality < 0.70:
            technical_notes.append(self.blindspots["low_signal_quality_warning"])

        tier_info = self.tiers[current_tier]

        return {
            "triage_tier": current_tier,
            "title": tier_info["title"],
            "urgency_level": tier_info["urgency_level"],
            "primary_action": tier_info["primary_action"],
            "recommended_timeframe": tier_info["recommended_timeframe"],
            "clinical_rationale": rationale,
            "technical_notes": technical_notes,
            "symptom_escalation_applied": symptom_escalation_applied,
            "symptoms_reported": reported_labels,
            "disclaimer": self.disclaimer,
        }


recommendation_engine = RecommendationEngine()
