"""Compute DS2 Risk Level Distribution Table for CR-11.

Evaluates how screening levels (LOW < 25, MODERATE 25-60, HIGH >= 60) behave across
all 45,673 test beats on held-out test set DS2 (evaluated once).
Calculates counts, column proportions, and Wilson 95% confidence intervals per true class.
"""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np

import pipeline
from dashboard_web.backend.app.risk_engine import RiskEngine, compute_wilson_ci
from dashboard_web.backend.app.signal_analysis import analyze_waveform

REPO_ROOT = Path(__file__).resolve().parents[1]
EXP_CONFIG_PATH = REPO_ROOT / "artifacts" / "phase2_corrected" / "experiment_config.json"
PRED_NPZ_PATH = REPO_ROOT / "artifacts" / "phase2_corrected" / "predictions.npz"
CONFIG_PATH = REPO_ROOT / "dashboard_web" / "backend" / "risk_config.json"


def main():
    with open(EXP_CONFIG_PATH) as f:
        exp_cfg = json.load(f)

    test_records = exp_cfg.get("test_records", [])
    pred_data = np.load(PRED_NPZ_PATH)
    y_test = pred_data["y_test"]
    proba_rf = pred_data["proba_rf"]  # Shape: (45673, 5)

    risk_engine = RiskEngine()
    rf_classes = ["F", "N", "Q", "S", "V"]  # rf.classes_ from scikit-learn
    labels = ["N", "S", "V", "F", "Q"]

    print(f"Extracting DS2 test beats from {len(test_records)} records...")
    beat_idx = 0

    distribution = {
        cls: {"LOW": 0, "MODERATE": 0, "HIGH": 0, "INCONCLUSIVE": 0, "total": 0}
        for cls in labels
    }

    for rec in test_records:
        signal, positions, symbols = pipeline._read_record(rec)
        rows, *_ = pipeline.extract_record_beats(signal, positions, symbols)
        for r in rows:
            true_label = r["label"]
            # Correctly map proba_rf columns using rf_classes order:
            probs = {c: float(proba_rf[beat_idx, rf_classes.index(c)]) for c in labels}

            w_norm = r["wave"]
            analysis = analyze_waveform(
                waveform=w_norm.tolist(),
                rr_prev=r["rr_prev"],
                rr_next=r["rr_next"],
                rr_local=r["rr_local"],
                experiment="phase2_offline",
                fs=360.0,
            )

            # Normalized entropy: H / ln(5)
            prob_vec = np.array([probs[c] for c in labels])
            nz = prob_vec[prob_vec > 1e-12]
            entropy = -float(np.sum(nz * np.log(nz)))
            norm_entropy = float(entropy / np.log(5.0))

            risk_res = risk_engine.compute_risk(
                probabilities=probs,
                rr_prev=r["rr_prev"],
                rr_next=r["rr_next"],
                rr_local=r["rr_local"],
                qrs_width_ms=analysis["qrs_width_ms"],
                r_amplitude=analysis["r_amplitude"],
                area_asymmetry=analysis["area_asymmetry"],
                signal_quality=analysis["quality"]["quality_score"],
                normalized_entropy=norm_entropy,
                experiment="phase2_offline",
            )

            level = risk_res["risk_level"]
            distribution[true_label][level] = distribution[true_label].get(level, 0) + 1
            distribution[true_label]["total"] += 1
            beat_idx += 1

    print(f"Evaluated {beat_idx} DS2 beats across 20 records.")

    # Calculate Wilson 95% CIs per cell
    table_data = {
        "total_test_beats": beat_idx,
        "classes": labels,
        "levels": ["LOW", "MODERATE", "HIGH", "INCONCLUSIVE"],
        "class_totals": {cls: distribution[cls]["total"] for cls in labels},
        "rows": {},
    }

    for lvl in ["LOW", "MODERATE", "HIGH", "INCONCLUSIVE"]:
        table_data["rows"][lvl] = {}
        for cls in labels:
            cnt = distribution[cls].get(lvl, 0)
            tot = distribution[cls]["total"]
            prop = float(cnt / tot) if tot > 0 else 0.0
            low, high = compute_wilson_ci(cnt, tot, confidence=0.95)
            table_data["rows"][lvl][cls] = {
                "count": cnt,
                "proportion": prop,
                "percentage": round(prop * 100.0, 2),
                "ci_lower": round(low, 4),
                "ci_upper": round(high, 4),
                "ci_lower_pct": round(low * 100.0, 2),
                "ci_upper_pct": round(high * 100.0, 2),
            }

    print("\n--- DS2 Level Distribution Table (Counts & Column %) ---")
    print("Level       | N (40,300)       | S (1,780)        | V (3,199)        | F (387)          | Q (7)")
    print("-" * 85)
    for lvl in ["LOW", "MODERATE", "HIGH", "INCONCLUSIVE"]:
        row_str = f"{lvl:<11} | "
        for cls in labels:
            cell = table_data["rows"][lvl][cls]
            cnt = cell["count"]
            pct = cell["percentage"]
            row_str += f"{cnt:>5} ({pct:>5.1f}%) | "
        print(row_str)

    # Update risk_config.json with the precomputed distribution table
    with open(CONFIG_PATH, "r") as f:
        cfg = json.load(f)

    cfg["ds2_level_distribution"] = table_data
    with open(CONFIG_PATH, "w") as f:
        json.dump(cfg, f, indent=2)

    print(f"\nUpdated {CONFIG_PATH} with ds2_level_distribution table.")


if __name__ == "__main__":
    main()
