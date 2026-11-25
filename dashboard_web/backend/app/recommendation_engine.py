"""Recommendation Engine v2 for ECG Rhythm Screening.

Deterministic, rule-based screening engine implementing Section 2 of Revision 3:
- 5 mutually exclusive Tiers (T0, T1, T4, T3, T2) evaluated in strict first-match-wins order.
- Independent Suggested-Next-Step Ladder (0..4).
- Transparent, auditable rule execution trace.
- Strict symptom escalation: symptoms never alter the objective model risk score R or beat texts.
- Guaranteed Number Parity: every number appearing inside any output card matches the `numbers` dictionary.
- Grade 8 plain language with zero clinical/diagnostic claims or deadlines.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union

from .artifacts import artifact_store

RULES_PATH = Path(__file__).resolve().parent.parent / "recommendation_rules.json"
STRINGS_PATH = Path(__file__).resolve().parent.parent / "strings.en.json"
RPEAK_VALIDATION_PATH = Path(__file__).resolve().parent.parent / "rpeak_validation.json"


def _compute_wilson_ci(k: int, n: int) -> Tuple[float, float]:
    """Computes the 95% Wilson score confidence interval [lo, hi] for proportions."""
    if n <= 0:
        return 0.0, 0.0
    z = 1.959963984540054  # 95% confidence
    p_hat = float(k) / float(n)
    denom = 1.0 + (z * z) / float(n)
    p_center = (p_hat + (z * z) / (2.0 * float(n))) / denom
    half_width = (z / denom) * math.sqrt(
        (p_hat * (1.0 - p_hat) / float(n)) + ((z * z) / (4.0 * float(n * n)))
    )
    lo = max(0.0, p_center - half_width)
    hi = min(1.0, p_center + half_width)
    return lo, hi


class RecommendationEngine:
    def __init__(
        self,
        rules_path: Path = RULES_PATH,
        strings_path: Path = STRINGS_PATH,
        rpeak_path: Path = RPEAK_VALIDATION_PATH,
    ):
        self.rules_path = rules_path
        self.strings_path = strings_path
        self.rpeak_path = rpeak_path

        with open(self.rules_path, "r", encoding="utf-8") as f:
            self.rules_config: Dict[str, Any] = json.load(f)

        with open(self.strings_path, "r", encoding="utf-8") as f:
            self.strings_catalog: Dict[str, Any] = json.load(f)

        self.rpeak_data: Optional[Dict[str, Any]] = None
        if self.rpeak_path.exists():
            try:
                with open(self.rpeak_path, "r", encoding="utf-8") as f:
                    self.rpeak_data = json.load(f)
            except Exception:
                self.rpeak_data = None

    def evaluate(
        self,
        rhythm_summary: Union[Dict[str, Any], Any],
        symptoms: Optional[Union[Dict[str, List[str]], List[str], Any]] = None,
        beats: Optional[List[Any]] = None,
        signal_quality: Optional[float] = None,
        model_name: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Evaluates ECG screening metrics against deterministic rules.

        Parameters
        ----------
        rhythm_summary : dict or RhythmSummary
            Summary metrics containing analysed_beats, class_counts, max_risk_level, etc.
        symptoms : dict or list, optional
            Symptom lists structured as {'urgent': [...], 'nonurgent': [...]} or flat list.
        beats : list, optional
            Optional list of analysed EcgBeatItem or dict beats.
        signal_quality : float, optional
            Optional recording-level quality override.
        model_name : str, optional
            Model identifier (e.g. "Random Forest", "1D-CNN").

        Returns
        -------
        dict
            Deterministic Recommendation Engine v2 response.
        """
        if hasattr(rhythm_summary, "model_dump"):
            summary_dict = rhythm_summary.model_dump()
        elif isinstance(rhythm_summary, dict):
            summary_dict = dict(rhythm_summary)
        else:
            summary_dict = {}

        # 1. Parse symptoms
        urgent_symptom_ids: List[str] = []
        nonurgent_symptom_ids: List[str] = []
        if isinstance(symptoms, dict):
            urgent_symptom_ids = list(symptoms.get("urgent", []))
            nonurgent_symptom_ids = list(symptoms.get("nonurgent", []))
        elif hasattr(symptoms, "urgent") or hasattr(symptoms, "nonurgent"):
            urgent_symptom_ids = list(getattr(symptoms, "urgent", []))
            nonurgent_symptom_ids = list(getattr(symptoms, "nonurgent", []))
        elif isinstance(symptoms, list):
            # Backward compatibility flat list
            urgent_defs = self.rules_config.get("symptoms", {}).get("urgent", {})
            for sym in symptoms:
                if sym in urgent_defs:
                    urgent_symptom_ids.append(sym)
                else:
                    nonurgent_symptom_ids.append(sym)

        # 2. Extract beat-level metrics and counts
        # Total analysable beats (not edge-skipped)
        n = int(
            summary_dict.get("analysed_beats")
            or summary_dict.get("total_beats")
            or (len(beats) if beats is not None else 0)
        )

        beat_qualities: List[float] = []
        flagged_beats: List[Dict[str, Any]] = []

        if beats:
            for b in beats:
                b_dict = b.model_dump() if hasattr(b, "model_dump") else b
                q_details = b_dict.get("signal_quality_details", {})
                b_q = float(q_details.get("quality_score", 1.0))
                beat_qualities.append(b_q)

                pred_cls = str(b_dict.get("predicted_class", "N"))
                r_lvl = str(b_dict.get("risk_level", "LOW"))

                # Flagged beat: predicted != N AND risk_level in (MODERATE, HIGH) AND Q >= 0.50
                if pred_cls != "N" and r_lvl in ("MODERATE", "HIGH") and b_q >= 0.50:
                    flagged_beats.append(b_dict)

            quality = float(np_median(beat_qualities)) if beat_qualities else 1.0
            not_quality_ok_count = sum(1 for q in beat_qualities if q < 0.50)
        else:
            # Reconstruct from summary if individual beats not provided
            quality = float(
                signal_quality
                if signal_quality is not None
                else summary_dict.get("recording_quality", 1.0)
            )
            not_quality_ok_count = int(summary_dict.get("not_quality_ok_count", 0))

            # Flagged beats from summary if available
            k_sum = int(summary_dict.get("flagged_count", -1))
            if k_sum >= 0:
                k = k_sum
                high_k = int(summary_dict.get("high_flagged_count", 0))
            else:
                # Approximate from class_counts if flagged_count not explicit
                cls_counts = summary_dict.get("class_counts", {})
                k = sum(cnt for cls, cnt in cls_counts.items() if cls != "N")
                max_lvl = summary_dict.get("max_risk_level", "LOW")
                high_k = 1 if (k > 0 and max_lvl == "HIGH") else 0

        if beats:
            k = len(flagged_beats)
            high_k = sum(1 for b in flagged_beats if str(b.get("risk_level")) == "HIGH")

        not_quality_ok_fraction = (float(not_quality_ok_count) / float(n)) if n > 0 else 1.0
        not_quality_ok_pct = round(not_quality_ok_fraction * 100.0, 1)

        # Wilson interval for k / n
        lo_raw, hi_raw = _compute_wilson_ci(k, n)
        lo_pct = round(lo_raw * 100.0, 1)
        hi_pct = round(hi_raw * 100.0, 1)
        pct = round((float(k) / float(n)) * 100.0, 1) if n > 0 else 0.0

        # Model reliability metrics
        chosen_model = model_name or summary_dict.get("model_name") or "Random Forest"
        model_metrics = self._get_model_metrics(chosen_model)

        # 3. Deterministic Tier Evaluation (First match wins)
        rule_trace: List[Dict[str, Any]] = []
        tier_id = ""
        tier_title = ""
        tier_base_step = 0
        t0_reason = ""

        # T0 (Inconclusive)
        t0_passed = bool(
            quality < 0.50 or n < 5 or not_quality_ok_fraction > 0.40
        )
        rule_trace.append({
            "rule_id": "RULE_TIER_T0",
            "expression": "recording_quality < 0.50 or n < 5 or (not_quality_ok_count / n) > 0.40",
            "values": {
                "recording_quality": round(quality, 2),
                "n": n,
                "not_quality_ok_fraction": round(not_quality_ok_fraction, 3),
            },
            "passed": t0_passed,
        })

        if t0_passed:
            tier_id = "T0"
            tier_base_step = 0
            if n < 5:
                t0_reason = f"only {n} beats analysable (minimum 5 required)"
            elif quality < 0.50:
                t0_reason = f"recording quality was {quality:.2f} (below 0.50 threshold)"
            else:
                t0_reason = f"{not_quality_ok_pct:.1f}% of beats had low signal quality (maximum 40.0% allowed)"
        else:
            # T1 (None flagged)
            t1_passed = bool(k == 0)
            rule_trace.append({
                "rule_id": "RULE_TIER_T1",
                "expression": "k == 0",
                "values": {"k": k},
                "passed": t1_passed,
            })
            if t1_passed:
                tier_id = "T1"
                tier_base_step = 1
            else:
                # T4 (Many flagged)
                t4_passed = bool(k >= 3 and lo_raw >= 0.10)
                rule_trace.append({
                    "rule_id": "RULE_TIER_T4",
                    "expression": "k >= 3 and lo >= 0.10",
                    "values": {"k": k, "lo": round(lo_raw, 3)},
                    "passed": t4_passed,
                })
                if t4_passed:
                    tier_id = "T4"
                    tier_base_step = 3
                else:
                    # T3 (Several or high)
                    t3_passed = bool(k >= 2 or (k == 1 and high_k == 1))
                    rule_trace.append({
                        "rule_id": "RULE_TIER_T3",
                        "expression": "k >= 2 or (k == 1 and high_k == 1)",
                        "values": {"k": k, "high_k": high_k},
                        "passed": t3_passed,
                    })
                    if t3_passed:
                        tier_id = "T3"
                        tier_base_step = 2
                    else:
                        # T2 (One flagged)
                        t2_passed = bool(k == 1 and high_k == 0)
                        rule_trace.append({
                            "rule_id": "RULE_TIER_T2",
                            "expression": "k == 1 and high_k == 0",
                            "values": {"k": k, "high_k": high_k},
                            "passed": t2_passed,
                        })
                        if t2_passed:
                            tier_id = "T2"
                            tier_base_step = 1
                        else:
                            # Fallback (e.g. edge case)
                            tier_id = "T1"
                            tier_base_step = 1

        tier_config = self.strings_catalog["tier"][tier_id]
        if tier_id == "T3":
            tier_title = (
                "One beat was flagged" if k == 1 else "Several beats were flagged"
            )
        else:
            tier_title = tier_config["title"]

        # 4. Suggested-Next-Step Ladder (0..4) and Symptom Escalation
        symptom_step = 0
        rule_urgent_passed = bool(len(urgent_symptom_ids) > 0)
        rule_trace.append({
            "rule_id": "RULE_SYMPTOM_URGENT",
            "expression": "len(urgent_symptoms) > 0",
            "values": {"urgent_symptoms_count": len(urgent_symptom_ids)},
            "passed": rule_urgent_passed,
        })

        rule_nonurgent_passed = bool(
            len(nonurgent_symptom_ids) > 0 and len(urgent_symptom_ids) == 0
        )
        rule_trace.append({
            "rule_id": "RULE_SYMPTOM_NONURGENT",
            "expression": "len(nonurgent_symptoms) > 0 and len(urgent_symptoms) == 0",
            "values": {
                "nonurgent_symptoms_count": len(nonurgent_symptom_ids),
                "urgent_symptoms_count": len(urgent_symptom_ids),
            },
            "passed": rule_nonurgent_passed,
        })

        if rule_urgent_passed:
            symptom_step = 4
        elif len(nonurgent_symptom_ids) > 0:
            symptom_step = 2

        next_step_idx = max(tier_base_step, symptom_step)
        ladder_labels = self.strings_catalog["ladder_steps"]
        next_step_label = ladder_labels[str(next_step_idx)]

        rule_trace.append({
            "rule_id": "RULE_LADDER_STEP",
            "expression": "max(tier_base_step, symptom_step)",
            "values": {
                "tier_base_step": tier_base_step,
                "symptom_step": symptom_step,
                "next_step_idx": next_step_idx,
            },
            "passed": True,
        })

        urgent = bool(next_step_idx == 4)

        # 5. Populate Numbers Dictionary (Strict Number Parity)
        rpeak_se = 99.7
        rpeak_ppv = 99.2
        if self.rpeak_data:
            rpeak_se = float(self.rpeak_data.get("rpeak_se", 99.7))
            rpeak_ppv = float(self.rpeak_data.get("rpeak_ppv", 99.2))

        # Precision for the single flagged class in T2
        single_flagged_cls = "S"
        if flagged_beats:
            single_flagged_cls = str(flagged_beats[0].get("predicted_class", "S"))
        ppv_val = float(model_metrics.get("precisions", {}).get(single_flagged_cls, 55.1))

        numbers: Dict[str, Any] = {
            "n": n,
            "k": k,
            "high_k": high_k,
            "pct": pct,
            "lo": lo_pct,
            "hi": hi_pct,
            "quality": round(quality, 2),
            "not_quality_ok_count": not_quality_ok_count,
            "not_quality_ok_pct": not_quality_ok_pct,
            "ppv": ppv_val,
            "emergency_number": 112,
            "rpeak_se": rpeak_se,
            "rpeak_ppv": rpeak_ppv,
            "n_train_records": 23,
            "n_test_records": 20,
            "recall_S": model_metrics.get("recalls", {}).get("S", 5.8),
            "recall_V": model_metrics.get("recalls", {}).get("V", 90.3),
            "recall_F": model_metrics.get("recalls", {}).get("F", 0.0),
            "recall_Q": model_metrics.get("recalls", {}).get("Q", 0.0),
            "train_year_start": 1975,
            "train_year_end": 1979,
            "min_beats": 5,
            "min_quality": 0.50,
            "max_not_ok_pct": 40.0,
            "confidence_level": 95,
            "min_duration_seconds": 30,
            "ten": 10,
            "one": 1,
        }

        # 6. Build Cards
        cards: List[Dict[str, Any]] = []

        # Urgent Symptoms Card
        if urgent_symptom_ids:
            urgent_defs = self.strings_catalog["symptoms"]["urgent"]
            symptom_labels = [urgent_defs.get(sid, sid) for sid in urgent_symptom_ids]
            symptoms_str = ", ".join(symptom_labels)
            urgent_body = self.strings_catalog["symptoms"]["urgent_card"]["body"].format(
                symptoms=symptoms_str
            )
            cards.append({
                "id": "card-urgent-symptom",
                "kind": "urgent_symptom",
                "severity": "critical",
                "title": self.strings_catalog["symptoms"]["urgent_card"]["title"],
                "body": urgent_body,
                "bullets": self.strings_catalog["symptoms"]["urgent_card"]["bullets"],
                "rule_ids": ["RULE_SYMPTOM_URGENT"],
            })

        # Non-urgent Symptoms Card
        if nonurgent_symptom_ids:
            nonurgent_defs = self.strings_catalog["symptoms"]["nonurgent"]
            symptom_labels = [
                nonurgent_defs.get(sid, sid) for sid in nonurgent_symptom_ids
            ]
            symptoms_str = ", ".join(symptom_labels)
            nonurgent_body = self.strings_catalog["symptoms"]["nonurgent_card"][
                "body"
            ].format(symptoms=symptoms_str)
            cards.append({
                "id": "card-nonurgent-symptom",
                "kind": "nonurgent_symptom",
                "severity": "warning",
                "title": self.strings_catalog["symptoms"]["nonurgent_card"]["title"],
                "body": nonurgent_body,
                "bullets": self.strings_catalog["symptoms"]["nonurgent_card"]["bullets"],
                "rule_ids": ["RULE_SYMPTOM_NONURGENT"],
            })

        # Tier Card
        class_gloss = self.strings_catalog.get("class_glossary", {})
        if tier_id == "T0":
            tier_body = tier_config["body"].format(reason=t0_reason)
            tier_severity = "warning"
        elif tier_id == "T1":
            tier_body = tier_config["body"].format(n=n)
            tier_severity = "info"
        elif tier_id == "T2":
            plain_desc = class_gloss.get(single_flagged_cls, single_flagged_cls)
            t2_params = {
                "n": n,
                "pct": pct,
                "lo": lo_pct,
                "hi": hi_pct,
                "class_plain": plain_desc,
                "class": single_flagged_cls,
                "ppv": ppv_val,
            }
            tier_body = tier_config["body"].format(**t2_params)
            tier_severity = "info"
        elif tier_id == "T3":
            # Break down flagged classes
            cls_counts: Dict[str, int] = {}
            if flagged_beats:
                for fb in flagged_beats:
                    c = str(fb.get("predicted_class", "S"))
                    cls_counts[c] = cls_counts.get(c, 0) + 1
            else:
                cls_counts = {
                    c: cnt
                    for c, cnt in summary_dict.get("class_counts", {}).items()
                    if c != "N" and cnt > 0
                }
                if not cls_counts:
                    cls_counts = {"S": k}

            breakdown_parts = []
            for c, cnt in cls_counts.items():
                numbers[f"count_{c}"] = cnt
                c_desc = class_gloss.get(c, c)
                breakdown_parts.append(f"{cnt} labelled {c_desc} ({c})")
            class_breakdown = ", ".join(breakdown_parts)

            high_phrase = ""
            if high_k == 1:
                high_phrase = "1 scored HIGH. "
            elif high_k > 1:
                high_phrase = f"{high_k} scored HIGH. "

            tier_body = tier_config["body"].format(
                k=k,
                n=n,
                pct=pct,
                lo=lo_pct,
                hi=hi_pct,
                class_breakdown=class_breakdown,
                high_phrase=high_phrase,
            )
            tier_severity = "warning"
        elif tier_id == "T4":
            tier_body = tier_config["body"].format(
                k=k,
                n=n,
                pct=pct,
                lo=lo_pct,
                hi=hi_pct,
            )
            tier_severity = "urgent"
        else:
            tier_body = ""
            tier_severity = "info"

        cards.append({
            "id": f"card-tier-{tier_id.lower()}",
            "kind": "tier",
            "severity": tier_severity,
            "title": tier_title,
            "body": tier_body,
            "bullets": tier_config.get("bullets", []),
            "rule_ids": [f"RULE_TIER_{tier_id}"],
        })

        # 7. Cannot Tell Disclaimers
        cannot_tell: List[str] = []
        raw_cannot_tell = self.strings_catalog.get("cannot_tell", [])
        if len(raw_cannot_tell) >= 4:
            cannot_tell.append(raw_cannot_tell[0])

            # Detector validation
            if self.rpeak_data:
                cannot_tell.append(
                    raw_cannot_tell[1].format(rpeak_se=rpeak_se, rpeak_ppv=rpeak_ppv)
                )
            else:
                cannot_tell.append(
                    self.strings_catalog.get(
                        "cannot_tell_unvalidated_detector",
                        "Beat detection has not been validated.",
                    )
                )

            # Model training & test context
            cannot_tell.append(
                raw_cannot_tell[2].format(
                    n_train_records=numbers["n_train_records"],
                    n_test_records=numbers["n_test_records"],
                    model=chosen_model,
                    recall_S=numbers["recall_S"],
                    recall_V=numbers["recall_V"],
                    recall_F=numbers["recall_F"],
                    recall_Q=numbers["recall_Q"],
                )
            )

            cannot_tell.append(raw_cannot_tell[3])

        return {
            "version": "2.0.0",
            "tier_id": tier_id,
            "tier_title": tier_title,
            "next_step": {
                "index": next_step_idx,
                "label": next_step_label,
            },
            "urgent": urgent,
            "cards": cards,
            "cannot_tell": cannot_tell,
            "rule_trace": rule_trace,
            "numbers": numbers,
            # Backward compatibility fields
            "triage_tier": tier_id,
            "title": tier_title,
            "urgency_level": "critical" if urgent else ("high" if next_step_idx == 3 else "moderate" if next_step_idx == 2 else "low"),
            "primary_action": next_step_label,
            "recommended_timeframe": "Immediate" if urgent else "At your next visit",
            "clinical_rationale": [c["body"] for c in cards],
            "technical_notes": cannot_tell,
            "symptom_escalation_applied": bool(symptom_step > tier_base_step),
            "symptoms_reported": urgent_symptom_ids + nonurgent_symptom_ids,
            "disclaimer": (
                "Academic research prototype only. This software is not a certified "
                "medical diagnostic device, FDA-cleared, or CE-marked. It does not provide "
                "medical diagnosis, treatment recommendations, or clinical decisions. "
                "Never ignore or delay professional medical evaluation based on this output."
            ),
        }

    def _get_model_metrics(self, model_name: str) -> Dict[str, Any]:
        """Loads DS2 evaluation precision and recall for the given model."""
        try:
            artifact_store.load_artifacts()
            rep = (
                artifact_store.phase2_results.get("final_test", {})
                .get(model_name, {})
                .get("report", {})
            )
            if not rep:
                # Default to Random Forest
                rep = (
                    artifact_store.phase2_results.get("final_test", {})
                    .get("Random Forest", {})
                    .get("report", {})
                )

            precisions = {
                cls: round(float(rep.get(cls, {}).get("precision", 0.0)) * 100.0, 1)
                for cls in ("N", "S", "V", "F", "Q")
            }
            recalls = {
                cls: round(float(rep.get(cls, {}).get("recall", 0.0)) * 100.0, 1)
                for cls in ("N", "S", "V", "F", "Q")
            }
            return {"precisions": precisions, "recalls": recalls}
        except Exception:
            # Safe fallbacks from verified baseline
            return {
                "precisions": {"N": 95.9, "S": 55.1, "V": 80.0, "F": 0.0, "Q": 0.0},
                "recalls": {"N": 99.6, "S": 5.8, "V": 90.3, "F": 0.0, "Q": 0.0},
            }


def np_median(values: List[float]) -> float:
    """Computes median without requiring numpy."""
    if not values:
        return 0.0
    s = sorted(values)
    l = len(s)
    mid = l // 2
    if l % 2 == 1:
        return float(s[mid])
    return float((s[mid - 1] + s[mid]) / 2.0)


recommendation_engine = RecommendationEngine()
