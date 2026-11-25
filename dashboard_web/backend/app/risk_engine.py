import json
import math
from pathlib import Path
from typing import Any, Literal
import numpy as np

RISK_CONFIG_PATH = Path(__file__).resolve().parents[1] / "risk_config.json"
REF_STATS_PATH = Path(__file__).resolve().parents[1] / "reference_stats.json"


def load_risk_config() -> dict[str, Any]:
    if RISK_CONFIG_PATH.is_file():
        return json.loads(RISK_CONFIG_PATH.read_text(encoding="utf-8"))
    return {
        "model_severity_weights": {"N": 0.0, "S": 0.5, "V": 0.9, "F": 0.7, "Q": 0.5},
        "risk_formula_weights": {"model_severity": 0.60, "rhythm_irregularity": 0.25, "morphology_deviation": 0.15},
        "thresholds": {"L1": 25.0, "L2": 60.0, "label": "provisional thresholds"},
        "confidence_cutpoints": {"low": 0.4, "high": 0.7},
    }


def load_reference_stats() -> dict[str, Any]:
    if REF_STATS_PATH.is_file():
        return json.loads(REF_STATS_PATH.read_text(encoding="utf-8"))
    return {
        "normal_morphology_reference": {
            "qrs_width_ms": {"median": 77.78, "mad": 11.11},
            "r_amplitude": {"median": 1.25, "mad": 0.35},
            "area_asymmetry": {"median": 0.05, "mad": 0.12},
        }
    }


def compute_wilson_ci(k: int, n: int, confidence: float = 0.95) -> tuple[float, float]:
    """Computes Wilson score 95% confidence interval for proportion k / n."""
    if n <= 0:
        return 0.0, 0.0
    z = 1.959963984540054  # 95% two-sided normal quantile
    p = k / n
    denom = 1.0 + (z**2) / n
    center = (p + (z**2) / (2 * n)) / denom
    margin = (z * math.sqrt((p * (1 - p)) / n + (z**2) / (4 * (n**2)))) / denom
    lower = max(0.0, center - margin)
    upper = min(1.0, center + margin)
    return float(lower), float(upper)


class RiskEngine:
    """Computes clinical-analogue screening risk levels, confidence, and burden metrics."""

    def __init__(self):
        self.config = load_risk_config()
        self.ref_stats = load_reference_stats()

    def compute_model_severity(self, probabilities: dict[str, float]) -> float:
        """A = sum_c w_c * p_c."""
        weights = self.config.get("model_severity_weights", {"N": 0.0, "S": 0.5, "V": 0.9, "F": 0.7, "Q": 0.5})
        severity = sum(weights.get(c, 0.0) * float(probabilities.get(c, 0.0)) for c in ("N", "S", "V", "F", "Q"))
        return float(np.clip(severity, 0.0, 1.0))

    def compute_rhythm_irregularity(
        self, rr_prev: float, rr_next: float | None, rr_local: float, experiment: str = "phase2_offline"
    ) -> float:
        """I = min(1, max(|ln(prev_ratio)|, |ln(next_ratio)|) / ln(1.5))."""
        if rr_local <= 0 or rr_prev <= 0:
            return 1.0

        ratio_prev = rr_prev / rr_local
        denom = math.log(1.5)
        dev_prev = abs(math.log(max(ratio_prev, 1e-6)))

        if experiment == "phase2_offline" and rr_next is not None and rr_next > 0:
            ratio_next = rr_next / rr_local
            dev_next = abs(math.log(max(ratio_next, 1e-6)))
            max_dev = max(dev_prev, dev_next)
        else:
            max_dev = dev_prev

        irregularity = max_dev / denom
        return float(np.clip(irregularity, 0.0, 1.0))

    def compute_morphology_deviation(
        self,
        qrs_width_ms: float | None,
        r_amplitude: float,
        area_asymmetry: float | None,
        experiment: str = "phase2_offline",
    ) -> dict[str, Any]:
        """Computes morphology deviation M in [0, 1] using robust statistics (CR-07, CR-08).

        Formula:
        robust_z = |x - median_N| / (1.4826 * max(MAD_N, epsilon))
        For Phase 2 (offline): M = min(1.0, mean(z_qrs, z_amp, z_asym) / 3.0)
        For Phase 4 (causal-at-R): offset and asymmetry are not computable because window ends at R.
        M is computed using available causal features (z_amp):
        M = min(1.0, z_amp / 3.0)
        """
        ref = self.ref_stats.get("normal_morphology_reference", {})
        qrs_ref = ref.get("qrs_duration_ms") or ref.get("qrs_width_ms", {"median": 30.56, "mad": 25.0})
        amp_ref = ref.get("r_amplitude", {"median": 4.36, "mad": 0.55})
        asym_ref = ref.get("area_asymmetry", {"median": 0.363, "mad": 0.137})

        eps = float(self.config.get("morphology_epsilon", 1e-4))

        def calc_z(val: float | None, median_n: float, mad_n: float) -> float | None:
            if val is None or not math.isfinite(val):
                return None
            denom = 1.4826 * max(mad_n, eps)
            return float(abs(val - median_n) / denom)

        z_amp = calc_z(r_amplitude, amp_ref["median"], amp_ref["mad"]) or 0.0

        if experiment == "phase4_causal" or qrs_width_ms is None or area_asymmetry is None:
            # Phase 4 causal window ends at R: offset and right area not computable
            z_qrs = None
            z_asym = None
            mean_z = z_amp
            m = float(np.clip(mean_z / 3.0, 0.0, 1.0))
            status = "causal-at-R (amplitude feature only; offset and right area unavailable)"
        else:
            z_qrs = calc_z(qrs_width_ms, qrs_ref["median"], qrs_ref["mad"]) or 0.0
            z_asym = calc_z(area_asymmetry, asym_ref["median"], asym_ref["mad"]) or 0.0
            mean_z = (z_qrs + z_amp + z_asym) / 3.0
            m = float(np.clip(mean_z / 3.0, 0.0, 1.0))
            status = "available (all 3 morphological features)"

        return {
            "morphology_score": m,
            "mean_robust_z": mean_z,
            "z_qrs_width": z_qrs,
            "z_r_amplitude": z_amp,
            "z_area_asymmetry": z_asym,
            "status": status,
        }

    def compute_risk(
        self,
        probabilities: dict[str, float],
        rr_prev: float,
        rr_next: float | None,
        rr_local: float,
        qrs_width_ms: float | None,
        r_amplitude: float,
        area_asymmetry: float | None,
        signal_quality: float,
        normalized_entropy: float,
        experiment: str = "phase2_offline",
    ) -> dict[str, Any]:
        """Computes composite score R in [0, 100], 3-level categorization, and confidence."""
        a = self.compute_model_severity(probabilities)
        i = self.compute_rhythm_irregularity(rr_prev, rr_next, rr_local, experiment)
        morph = self.compute_morphology_deviation(qrs_width_ms, r_amplitude, area_asymmetry, experiment)
        m = morph["morphology_score"]

        weights = self.config.get(
            "risk_formula_weights",
            {"model_severity": 0.60, "rhythm_irregularity": 0.25, "morphology_deviation": 0.15},
        )
        w_a = weights.get("model_severity", 0.60)
        w_i = weights.get("rhythm_irregularity", 0.25)
        w_m = weights.get("morphology_deviation", 0.15)

        raw_r = 100.0 * (w_a * a + w_i * i + w_m * m)
        risk_score = float(np.clip(raw_r, 0.0, 100.0))

        # Confidence: C = (1 - H) * Q
        confidence_score = float(np.clip((1.0 - normalized_entropy) * signal_quality, 0.0, 1.0))
        cutpoints = self.config.get("confidence_cutpoints", {"low": 0.4, "high": 0.7})

        if confidence_score < cutpoints["low"]:
            confidence_level = "Low"
        elif confidence_score < cutpoints["high"]:
            confidence_level = "Medium"
        else:
            confidence_level = "High"

        # Risk Level determination
        thresh = self.config.get("thresholds", {"L1": 25.0, "L2": 60.0})
        l1 = thresh.get("L1", 25.0)
        l2 = thresh.get("L2", 60.0)

        if signal_quality < 0.5:
            risk_level = "INCONCLUSIVE"
            level_text = "Inconclusive Quality"
            level_icon = "AlertTriangle"
            interpretation_note = (
                "Signal quality is below acceptable threshold (Q < 0.50). "
                "Risk level is not assigned due to waveform artifacts."
            )
        else:
            if risk_score < l1:
                risk_level = "LOW"
                level_text = "LOW"
                level_icon = "CheckCircle"
            elif risk_score < l2:
                risk_level = "MODERATE"
                level_text = "MODERATE"
                level_icon = "AlertCircle"
            else:
                risk_level = "HIGH"
                level_text = "HIGH"
                level_icon = "AlertOctagon"

            if risk_level == "HIGH" and confidence_level == "Low":
                interpretation_note = "High score, low confidence: do not over-interpret"
            else:
                interpretation_note = "Model-estimated screening level (provisional thresholds)"

        return {
            "risk_score": risk_score,
            "risk_level": risk_level,
            "level_text": level_text,
            "level_icon": level_icon,
            "threshold_label": thresh.get("label", "provisional thresholds"),
            "confidence_score": confidence_score,
            "confidence_level": confidence_level,
            "interpretation_note": interpretation_note,
            "components": {
                "model_severity_A": a,
                "rhythm_irregularity_I": i,
                "morphology_deviation_M": m,
                "weights": {"A": w_a, "I": w_i, "M": w_m},
                "robust_z_scores": {
                    "qrs_width": morph["z_qrs_width"],
                    "r_amplitude": morph["z_r_amplitude"],
                    "area_asymmetry": morph["z_area_asymmetry"],
                },
            },
        }

    def compute_sequence_summary(self, beat_results: list[dict[str, Any]]) -> dict[str, Any]:
        """Computes ectopic burden, Wilson 95% CIs, HRV metrics, and 90th-percentile sequence level."""
        n_beats = len(beat_results)
        if n_beats == 0:
            return {}

        class_counts = {"N": 0, "S": 0, "V": 0, "F": 0, "Q": 0}
        risk_scores = []
        rr_intervals = []

        for b in beat_results:
            cls = b.get("predicted_class", "N")
            class_counts[cls] = class_counts.get(cls, 0) + 1
            risk_scores.append(float(b.get("risk", {}).get("risk_score", 0.0)))
            rr = b.get("rr_prev")
            if rr is not None and rr > 0:
                rr_intervals.append(float(rr))

        ectopic_count = n_beats - class_counts["N"]
        ectopic_burden = float(ectopic_count / n_beats)

        wilson_cis = {}
        for c, count in class_counts.items():
            low, high = compute_wilson_ci(count, n_beats, confidence=0.95)
            wilson_cis[c] = {"count": count, "proportion": count / n_beats, "ci_lower": low, "ci_upper": high}

        # HRV Metrics (converted from samples at 360 Hz to ms)
        fs = 360.0
        if len(rr_intervals) >= 2:
            rr_ms = [r * (1000.0 / fs) for r in rr_intervals]
            sdnn_ms = float(np.std(rr_ms, ddof=1)) if len(rr_ms) > 1 else 0.0
            diffs = np.diff(rr_ms)
            rmssd_ms = float(np.sqrt(np.mean(diffs**2)))
            pnn50 = float(np.mean(np.abs(diffs) > 50.0))
        else:
            sdnn_ms = 0.0
            rmssd_ms = 0.0
            pnn50 = 0.0

        # Sequence level from 90th percentile score
        p90_score = float(np.percentile(risk_scores, 90))
        thresh = self.config.get("thresholds", {"L1": 25.0, "L2": 60.0})
        l1 = thresh.get("L1", 25.0)
        l2 = thresh.get("L2", 60.0)

        if p90_score < l1:
            seq_level = "LOW"
        elif p90_score < l2:
            seq_level = "MODERATE"
        else:
            seq_level = "HIGH"

        return {
            "total_beats": n_beats,
            "ectopic_count": ectopic_count,
            "ectopic_burden": ectopic_burden,
            "class_proportions_with_wilson_95": wilson_cis,
            "hrv_metrics": {
                "sdnn_ms": sdnn_ms,
                "rmssd_ms": rmssd_ms,
                "pnn50": pnn50,
            },
            "p90_risk_score": p90_score,
            "sequence_risk_level": seq_level,
            "disclaimer": "Sequence summary. Short, annotated-beat sequences are not a continuous Holter rhythm diagnosis.",
        }


risk_engine = RiskEngine()
