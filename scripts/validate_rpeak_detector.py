#!/usr/bin/env python3
"""
Validation Benchmark for Pan-Tompkins R-Peak Detector on MIT-BIH Arrhythmia Database.

Evaluates Sensitivity (Se), Positive Predictivity (+P), and F1 Score across all
43 records (23 DS1 records, 20 DS2 records) using ANSI/AAMI EC57 tolerance (+/- 150 ms).

Acceptance Criteria:
- Overall Sensitivity (Se) >= 99.0%
- Overall Positive Predictivity (+P) >= 99.0%
"""

import json
from pathlib import Path
import sys
import numpy as np

# Ensure project root is on PYTHONPATH
PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

import pipeline
from dashboard_web.backend.app.rpeak_detector import pan_tompkins_detector

# AAMI beat types to include in ground truth evaluation
AAMI_BEATS = {
    "N", "L", "R", "B", "A", "a", "J", "S", "V", "r", "F", "e", "j", "n", "E", "/", "f", "Q", "?"
}
MATCH_TOLERANCE_SAMPLES = 54  # 150 ms at 360 Hz


def evaluate_record(record_id: str):
    sig, ann_sample, ann_symbol = pipeline._read_record(record_id)
    beat_mask = [sym in AAMI_BEATS for sym in ann_symbol]
    ref_beats = ann_sample[beat_mask]

    det_peaks = pan_tompkins_detector(sig, fs=360.0)

    # Greedy matching with tolerance
    matched_ref = np.zeros(len(ref_beats), dtype=bool)
    matched_det = np.zeros(len(det_peaks), dtype=bool)

    j = 0
    for i, r in enumerate(ref_beats):
        while j < len(det_peaks) and det_peaks[j] < r - MATCH_TOLERANCE_SAMPLES:
            j += 1
        k = j
        while k < len(det_peaks) and det_peaks[k] <= r + MATCH_TOLERANCE_SAMPLES:
            if not matched_det[k]:
                matched_ref[i] = True
                matched_det[k] = True
                break
            k += 1

    tp = int(np.sum(matched_ref))
    fn = int(len(ref_beats) - tp)
    fp = int(len(det_peaks) - np.sum(matched_det))

    se = float(tp / (tp + fn)) if (tp + fn) > 0 else 0.0
    pp = float(tp / (tp + fp)) if (tp + fp) > 0 else 0.0
    f1 = float(2 * tp / (2 * tp + fp + fn)) if (2 * tp + fp + fn) > 0 else 0.0

    return {
        "record": record_id,
        "ref_beats": len(ref_beats),
        "det_peaks": len(det_peaks),
        "tp": tp,
        "fn": fn,
        "fp": fp,
        "sensitivity": round(se, 5),
        "positive_predictivity": round(pp, 5),
        "f1": round(f1, 5),
    }


def main():
    ds1, ds2 = pipeline.check_record_split()
    all_records = sorted(ds1 + ds2)
    print(f"Validating Pan-Tompkins Detector across {len(all_records)} MIT-BIH records...")
    print(f"{'Record':<8} {'Ref Beats':<10} {'Det Peaks':<10} {'TP':<8} {'FN':<6} {'FP':<6} {'Se (%)':<10} {'+P (%)':<10} {'F1':<8}")
    print("-" * 80)

    results = []
    tot_ref = 0
    tot_det = 0
    tot_tp = 0
    tot_fn = 0
    tot_fp = 0

    for rec in all_records:
        res = evaluate_record(rec)
        results.append(res)
        tot_ref += res["ref_beats"]
        tot_det += res["det_peaks"]
        tot_tp += res["tp"]
        tot_fn += res["fn"]
        tot_fp += res["fp"]

        print(
            f"{res['record']:<8} "
            f"{res['ref_beats']:<10} "
            f"{res['det_peaks']:<10} "
            f"{res['tp']:<8} "
            f"{res['fn']:<6} "
            f"{res['fp']:<6} "
            f"{res['sensitivity']*100:<10.2f} "
            f"{res['positive_predictivity']*100:<10.2f} "
            f"{res['f1']:<8.4f}"
        )

    tot_se = tot_tp / (tot_tp + tot_fn) if (tot_tp + tot_fn) > 0 else 0.0
    tot_pp = tot_tp / (tot_tp + tot_fp) if (tot_tp + tot_fp) > 0 else 0.0
    tot_f1 = 2 * tot_tp / (2 * tot_tp + tot_fp + tot_fn) if (2 * tot_tp + tot_fp + tot_fn) > 0 else 0.0

    print("=" * 80)
    print(
        f"{'TOTAL':<8} "
        f"{tot_ref:<10} "
        f"{tot_det:<10} "
        f"{tot_tp:<8} "
        f"{tot_fn:<6} "
        f"{tot_fp:<6} "
        f"{tot_se*100:<10.2f} "
        f"{tot_pp*100:<10.2f} "
        f"{tot_f1:<8.4f}"
    )

    pass_se = tot_se >= 0.990
    pass_pp = tot_pp >= 0.990
    print("\nAcceptance Evaluation:")
    print(f"Overall Sensitivity:          {tot_se*100:.3f}% (Required: >= 99.0%) -> {'PASS' if pass_se else 'FAIL'}")
    print(f"Overall Positive Predictivity: {tot_pp*100:.3f}% (Required: >= 99.0%) -> {'PASS' if pass_pp else 'FAIL'}")

    benchmark_data = {
        "num_records": len(all_records),
        "total_reference_beats": tot_ref,
        "total_detected_peaks": tot_det,
        "total_tp": tot_tp,
        "total_fn": tot_fn,
        "total_fp": tot_fp,
        "overall_sensitivity": round(tot_se, 5),
        "overall_positive_predictivity": round(tot_pp, 5),
        "overall_f1": round(tot_f1, 5),
        "tolerance_ms": 150.0,
        "acceptance_pass": bool(pass_se and pass_pp),
        "per_record": results,
    }

    out_file = PROJECT_ROOT / "dashboard_web" / "backend" / "rpeak_benchmark.json"
    with open(out_file, "w") as f:
        json.dump(benchmark_data, f, indent=2)
    print(f"\nSaved benchmark results to {out_file}")

    if not (pass_se and pass_pp):
        sys.exit(1)


if __name__ == "__main__":
    main()
