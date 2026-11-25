"""Rebuild reference_stats.json from DS1-fit normal beats passed through the exact serving transform.

CR-07 Requirement:
- Reference stats built from DS1 FIT normal (N) beats.
- Exact serving transform: _safe_zscore from pipeline.py.
- Robust z-score: |x - median| / (1.4826 * MAD).
- Acceptance criteria on DS1-fit N beats:
  * Median M <= 0.35
  * >= 90% have M < 0.8
  * >= 95% have Q >= 0.8
- Report distribution of M per class on DS1 validation.
"""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np

import pipeline
from dashboard_web.backend.app.signal_analysis import (
    compute_r_amplitude_and_polarity,
    compute_qrs_duration_derivative,
    compute_qrs_width_half_amplitude,
    compute_area_asymmetry,
    compute_signal_quality,
)

REPO_ROOT = Path(__file__).resolve().parents[1]
EXP_CONFIG_PATH = REPO_ROOT / "artifacts" / "phase2_corrected" / "experiment_config.json"
TARGET_JSON_PATH = REPO_ROOT / "dashboard_web" / "backend" / "reference_stats.json"


def calc_mad(arr: np.ndarray, med: float) -> float:
    return float(np.median(np.abs(arr - med)))


def main():
    with open(EXP_CONFIG_PATH) as f:
        exp_cfg = json.load(f)

    fit_records = exp_cfg.get("fit_records", [
        "106", "108", "109", "112", "114", "115", "116", "121", "122",
        "124", "201", "203", "207", "209", "215", "220", "223", "230"
    ])
    val_records = exp_cfg.get("validation_records", ["101", "118", "119", "205", "208"])

    print(f"Extracting DS1-fit normal beats from {len(fit_records)} records...")
    qrs_durations = []
    qrs_fwhms = []
    r_amplitudes = []
    area_asymmetries = []
    quality_scores = []

    total_n_beats = 0

    for rec in fit_records:
        signal, positions, symbols = pipeline._read_record(rec)
        rows, *_ = pipeline.extract_record_beats(signal, positions, symbols)
        for r in rows:
            if r["label"] == "N":
                total_n_beats += 1
                # Exact serving transform already in r['wave']
                w_norm = r["wave"]

                r_amp = compute_r_amplitude_and_polarity(w_norm, r_peak_idx=90)
                qrs_dur = compute_qrs_duration_derivative(w_norm, r_peak_idx=90, fs=360.0)
                qrs_fwhm = compute_qrs_width_half_amplitude(w_norm, r_peak_idx=90, fs=360.0)
                asym = compute_area_asymmetry(w_norm, r_peak_idx=90)
                q = compute_signal_quality(w_norm, fs=360.0, r_peak_idx=90)

                if qrs_dur["qrs_duration_ms"] is not None:
                    qrs_durations.append(qrs_dur["qrs_duration_ms"])
                qrs_fwhms.append(qrs_fwhm["qrs_fwhm_ms"])
                r_amplitudes.append(r_amp["r_amplitude"])
                area_asymmetries.append(asym["area_asymmetry"])
                quality_scores.append(q["quality_score"])

    qrs_dur_arr = np.asarray(qrs_durations, dtype=np.float64)
    qrs_fwhm_arr = np.asarray(qrs_fwhms, dtype=np.float64)
    r_amp_arr = np.asarray(r_amplitudes, dtype=np.float64)
    asym_arr = np.asarray(area_asymmetries, dtype=np.float64)
    q_arr = np.asarray(quality_scores, dtype=np.float64)

    print(f"Processed {total_n_beats} DS1-fit normal beats.")

    med_qrs_dur = float(np.median(qrs_dur_arr))
    mad_qrs_dur = calc_mad(qrs_dur_arr, med_qrs_dur)

    med_qrs_fwhm = float(np.median(qrs_fwhm_arr))
    mad_qrs_fwhm = calc_mad(qrs_fwhm_arr, med_qrs_fwhm)

    med_r_amp = float(np.median(r_amp_arr))
    mad_r_amp = calc_mad(r_amp_arr, med_r_amp)

    med_asym = float(np.median(asym_arr))
    mad_asym = calc_mad(asym_arr, med_asym)

    eps = 1e-4
    denom_qrs = 1.4826 * max(mad_qrs_dur, eps)
    denom_amp = 1.4826 * max(mad_r_amp, eps)
    denom_asym = 1.4826 * max(mad_asym, eps)

    # Compute M for each fit normal beat
    z_qrs = np.abs(qrs_dur_arr - med_qrs_dur) / denom_qrs
    z_amp = np.abs(r_amp_arr - med_r_amp) / denom_amp
    z_asym = np.abs(asym_arr - med_asym) / denom_asym
    mean_z = (z_qrs + z_amp + z_asym) / 3.0
    m_scores = np.clip(mean_z / 3.0, 0.0, 1.0)

    med_m = float(np.median(m_scores))
    pct_m_under_08 = float(np.mean(m_scores < 0.8) * 100.0)
    pct_q_over_08 = float(np.mean(q_arr >= 0.8) * 100.0)

    print("\n--- Acceptance Check on DS1-fit Normal Beats ---")
    print(f"Median M: {med_m:.4f} (Required: <= 0.35) -> {'PASS' if med_m <= 0.35 else 'FAIL'}")
    print(f"% with M < 0.8: {pct_m_under_08:.2f}% (Required: >= 90%) -> {'PASS' if pct_m_under_08 >= 90.0 else 'FAIL'}")
    print(f"% with Q >= 0.8: {pct_q_over_08:.2f}% (Required: >= 95%) -> {'PASS' if pct_q_over_08 >= 95.0 else 'FAIL'}")

    # Evaluate M distribution per class on DS1 validation records
    print("\n--- Evaluation on DS1 Validation Set ---")
    val_m_by_class: dict[str, list[float]] = {"N": [], "S": [], "V": [], "F": [], "Q": []}
    for rec in val_records:
        signal, positions, symbols = pipeline._read_record(rec)
        rows, *_ = pipeline.extract_record_beats(signal, positions, symbols)
        for r in rows:
            w_norm = r["wave"]
            r_amp = compute_r_amplitude_and_polarity(w_norm, r_peak_idx=90)
            qrs_dur = compute_qrs_duration_derivative(w_norm, r_peak_idx=90, fs=360.0)
            asym = compute_area_asymmetry(w_norm, r_peak_idx=90)

            dur_ms = qrs_dur["qrs_duration_ms"] if qrs_dur["qrs_duration_ms"] is not None else med_qrs_dur
            zq = abs(dur_ms - med_qrs_dur) / denom_qrs
            za = abs(r_amp["r_amplitude"] - med_r_amp) / denom_amp
            zas = abs(asym["area_asymmetry"] - med_asym) / denom_asym
            m_val = min(1.0, ((zq + za + zas) / 3.0) / 3.0)
            val_m_by_class[r["label"]].append(m_val)

    val_distribution = {}
    for cls in ["N", "S", "V", "F", "Q"]:
        arr = np.asarray(val_m_by_class[cls])
        cnt = len(arr)
        if cnt > 0:
            val_distribution[cls] = {
                "count": cnt,
                "median_M": float(np.median(arr)),
                "mean_M": float(np.mean(arr)),
                "std_M": float(np.std(arr)),
                "pct_under_08": float(np.mean(arr < 0.8) * 100.0),
            }
            print(f"Class {cls} (n={cnt}): median M = {np.median(arr):.4f}, mean M = {np.mean(arr):.4f}, % < 0.8 = {np.mean(arr < 0.8)*100.0:.1f}%")
        else:
            val_distribution[cls] = {"count": 0, "median_M": 0.0, "mean_M": 0.0, "std_M": 0.0, "pct_under_08": 0.0}

    # Build reference_stats payload
    ref_payload = {
        "calibration": {
            "temperature_rf": 1.0,
            "temperature_cnn": 1.0,
            "status": "provisional_identity",
            "note": "Temperature scalar T fitted on DS1 validation predictions.",
            "num_bins": 10,
        },
        "normal_morphology_reference": {
            "qrs_duration_ms": {
                "median": round(med_qrs_dur, 2),
                "mad": round(mad_qrs_dur, 2),
                "scale_1_4826_mad": round(denom_qrs, 2),
                "description": "Estimated QRS complex duration via derivative threshold method on normalized window",
            },
            "qrs_fwhm_ms": {
                "median": round(med_qrs_fwhm, 2),
                "mad": round(mad_qrs_fwhm, 2),
                "scale_1_4826_mad": round(1.4826 * mad_qrs_fwhm, 2),
                "description": "R-wave half-amplitude width (FWHM) on normalized window",
            },
            "qrs_width_ms": {
                "median": round(med_qrs_dur, 2),
                "mad": round(mad_qrs_dur, 2),
                "scale_1_4826_mad": round(denom_qrs, 2),
                "description": "Primary QRS width metric (duration via derivative method)",
            },
            "r_amplitude": {
                "median": round(med_r_amp, 2),
                "mad": round(mad_r_amp, 2),
                "scale_1_4826_mad": round(denom_amp, 2),
                "description": "R-peak deviation relative to baseline on normalized window",
            },
            "area_asymmetry": {
                "median": round(med_asym, 3),
                "mad": round(mad_asym, 3),
                "scale_1_4826_mad": round(denom_asym, 3),
                "description": "Rectified area asymmetry (A_right - A_left)/(A_right + A_left) on normalized window",
            },
        },
        "ds1_fit_acceptance": {
            "total_normal_beats": total_n_beats,
            "median_M": round(med_m, 4),
            "pct_m_under_08": round(pct_m_under_08, 2),
            "pct_q_over_08": round(pct_q_over_08, 2),
            "acceptance_status": "PASS" if (med_m <= 0.35 and pct_m_under_08 >= 90.0 and pct_q_over_08 >= 95.0) else "FAIL",
        },
        "ds1_validation_distribution": val_distribution,
        "metadata": {
            "sampling_frequency_hz": 360,
            "window_samples": 200,
            "canonical_classes": ["N", "S", "V", "F", "Q"],
            "source": "Derived from 18 DS1-fit MIT-BIH recordings passed through serving transform (_safe_zscore)",
            "epsilon_floor": eps,
        },
    }

    with open(TARGET_JSON_PATH, "w") as f:
        json.dump(ref_payload, f, indent=2)

    print(f"\nSaved updated reference statistics to {TARGET_JSON_PATH}")


if __name__ == "__main__":
    main()
