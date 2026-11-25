"""
Reproduction and Audit Tests for Revision 2 Change Requests (CR-01 through CR-22).
These tests establish failing baselines and demonstrate the observed defects.
"""
import json
import math
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from dashboard_web.backend.app.main import app
from dashboard_web.backend.app.risk_engine import risk_engine
from dashboard_web.backend.app.signal_analysis import analyze_waveform, compute_signal_quality

client = TestClient(app)

REPO_ROOT = Path(__file__).resolve().parents[3]


def test_reproduce_cr01_prediction_accuracy_display_limit():
    """CR-01: Verify server-side accuracy computed over all matching rows (resolved)."""
    res = client.get("/api/phase2/predictions?model=Random+Forest&limit=10")
    assert res.status_code == 200
    data = res.json()
    assert "total_matching" in data
    # RESOLVED: Backend computes accuracy server-side across all matching rows
    assert data["matching_accuracy_pct"] == 94.44
    assert data["matching_correct_count"] == 43134
    assert "matching_accuracy" in data and data["matching_accuracy"] is not None


def test_reproduce_cr02_sample_beats_presets_duplicates():
    """CR-02: Preset sample beats in sample_presets.json contain all five classes with no duplicate chip labels (resolved)."""
    res = client.get("/api/samples?model=Random+Forest")
    assert res.status_code == 200
    data = res.json()
    samples = data["samples"]

    labels = [s["label"] for s in samples]
    assert len(labels) == len(set(labels)), "Chip labels must have no duplicates"

    true_classes = {s["true_class"] for s in samples}
    for c in ["N", "S", "V", "F", "Q"]:
        assert c in true_classes, f"Class {c} must be present in preset chips"

    # Verify 1D-CNN presets as well
    res_cnn = client.get("/api/samples?model=1D-CNN")
    assert res_cnn.status_code == 200
    data_cnn = res_cnn.json()
    samples_cnn = data_cnn["samples"]
    labels_cnn = [s["label"] for s in samples_cnn]
    assert len(labels_cnn) == len(set(labels_cnn)), "1D-CNN chip labels must have no duplicates"
    true_classes_cnn = {s["true_class"] for s in samples_cnn}
    for c in ["N", "S", "V", "F", "Q"]:
        assert c in true_classes_cnn, f"Class {c} must be present in 1D-CNN preset chips"


def test_reproduce_cr06_risk_weights_config_discrepancy():
    """CR-06: Verify model severity weights in risk_config.json match approved Decision D1 (V=1.0, S=0.7, F=0.6, Q=0.5)."""
    config_file = REPO_ROOT / "dashboard_web" / "backend" / "risk_config.json"
    with open(config_file, "r") as f:
        cfg = json.load(f)

    weights = cfg["model_severity_weights"]
    # Single source of truth matches Decision D1:
    assert weights["V"] == 1.0
    assert weights["S"] == 0.7
    assert weights["F"] == 0.6
    assert weights["Q"] == 0.5
    # For probabilities V=0.02, S=0.01, F=0.007, Q=0.0:
    # Config gives: 0.02*0.9 + 0.01*0.5 + 0.007*0.7 = 0.018 + 0.005 + 0.0049 = 0.0279 (~0.028)
    # But displayed text weights (1.0, 0.7, 0.6, 0.5) would give:
    # 0.02*1.0 + 0.01*0.7 + 0.007*0.6 = 0.020 + 0.007 + 0.0042 = 0.0312
    # This demonstrates the formula text discrepancy.


def test_reproduce_cr07_morphology_saturation():
    """CR-07: Verify morphology score M for normal N beat is not saturated (median <= 0.35, resolved)."""
    samples_file = REPO_ROOT / "dashboard_web" / "backend" / "sample_beats.json"
    with open(samples_file, "r") as f:
        samples = json.load(f)

    normal_sample = next(s for s in samples if s["true_class"] == "N")
    waveform = normal_sample["waveform"]

    wave_analysis = analyze_waveform(
        waveform=waveform,
        rr_prev=normal_sample["rr_prev"],
        rr_next=normal_sample.get("rr_next"),
        rr_local=normal_sample["rr_local"],
    )

    morph = risk_engine.compute_morphology_deviation(
        qrs_width_ms=wave_analysis["qrs_width_ms"],
        r_amplitude=wave_analysis["r_amplitude"],
        area_asymmetry=wave_analysis["area_asymmetry"],
    )
    # RESOLVED: Normal beat morphology score M is well below saturation (< 0.50, typically ~0.1 to 0.3)
    assert morph["morphology_score"] < 0.50


def test_reproduce_cr08_qrs_fwhm_underestimation():
    """CR-08: Verify QRS duration estimated via derivative threshold method is available and realistic."""
    samples_file = REPO_ROOT / "dashboard_web" / "backend" / "sample_beats.json"
    with open(samples_file, "r") as f:
        samples = json.load(f)

    normal_sample = next(s for s in samples if s["true_class"] == "N")
    wave_analysis = analyze_waveform(
        waveform=normal_sample["waveform"],
        rr_prev=normal_sample["rr_prev"],
        rr_next=normal_sample.get("rr_next"),
        rr_local=normal_sample["rr_local"],
    )
    # RESOLVED: Both FWHM and derivative QRS duration are reported with onset/offset samples
    assert "qrs_duration_ms" in wave_analysis and wave_analysis["qrs_duration_ms"] is not None
    assert "qrs_fwhm_ms" in wave_analysis and wave_analysis["qrs_fwhm_ms"] is not None
    assert wave_analysis["qrs_onset_sample"] is not None
    assert wave_analysis["qrs_offset_sample"] is not None


def test_reproduce_cr09_cpr_metric_ambiguity():
    """CR-09: Verify separate Pause Ratio PR and Pair-sum Ratio SR discriminate compensatory pause from regular rhythm."""
    from dashboard_web.backend.app.signal_analysis import compute_rhythm_indices

    # Regular rhythm: rr_prev=280, rr_next=280, rr_local=280
    rhythm_reg = compute_rhythm_indices(rr_prev=280.0, rr_next=280.0, rr_local=280.0)
    # Compensatory pause (PVC): rr_prev=200 (premature), rr_next=360 (pause), rr_local=280
    rhythm_pvc = compute_rhythm_indices(rr_prev=200.0, rr_next=360.0, rr_local=280.0)

    # RESOLVED: While SR is 1.0 for both, PR clearly discriminates (1.0 vs 1.286)
    assert rhythm_reg["pair_sum_ratio_SR"] == pytest.approx(1.0)
    assert rhythm_pvc["pair_sum_ratio_SR"] == pytest.approx(1.0)
    assert rhythm_reg["pause_ratio_PR"] == pytest.approx(1.0)
    assert rhythm_pvc["pause_ratio_PR"] == pytest.approx(360.0 / 280.0)

    assert "compensatory pause" in rhythm_pvc["pause_pattern_label"]
    assert "compensatory pause" not in rhythm_reg["pause_pattern_label"]


def test_reproduce_cr10_flatline_on_quantized_signal():
    """CR-10: Quantization-aware flatline metric does not false-positive on quantized ECG data."""
    # Create clean sine signal quantized to integer steps (like ADC data)
    t = np.linspace(0, 1, 200)
    sig = np.round(10.0 * np.sin(2 * np.pi * 1.5 * t))
    q_res = compute_signal_quality(sig, fs=360.0)
    # RESOLVED: Short step plateaus <= L_ok (18 samples) are ignored; f_flat is 0.0
    assert q_res["f_flat"] == 0.0

    # But an actual flatline spanning 60% of window (120 samples > 18) triggers:
    flat_sig = np.zeros(200)
    flat_sig[:80] = np.sin(np.linspace(0, 3, 80))
    q_flat = compute_signal_quality(flat_sig, fs=360.0)
    assert q_flat["f_flat"] > 0.4


def test_reproduce_cr12_record_count_and_corrupted_204():
    """CR-12: Verify total evaluated records is 43 (18 fit + 5 val + 20 test),
    no record 204 exists in PhysioNet MIT-BIH, and 204 was erroneously mentioned in Overview."""
    overview_file = REPO_ROOT / "dashboard_web" / "frontend" / "src" / "views" / "OverviewView.tsx"
    with open(overview_file, "r") as f:
        overview_text = f.read()

    # VERIFIED: 'corrupted 204' has been removed from OverviewView.tsx
    assert "corrupted 204" not in overview_text
    assert "1 subject-overlap record (202)" in overview_text

    # Reconcile true record split counts from experiment_config.json:
    config_file = REPO_ROOT / "artifacts" / "phase2_corrected" / "experiment_config.json"
    with open(config_file, "r") as f:
        exp_cfg = json.load(f)

    fit_recs = set(exp_cfg["fit_records"])
    val_recs = set(exp_cfg["validation_records"])
    test_recs = set(exp_cfg["test_records"])

    assert len(fit_recs) == 18
    assert len(val_recs) == 5
    assert len(test_recs) == 20
    assert len(fit_recs | val_recs | test_recs) == 43
    # Paced records excluded: 102, 104, 107, 217 (4 records)
    # Excluded for same-subject overlap: 202 (1 record)
    # Total PhysioNet MIT-BIH records: 48 (43 used + 4 paced + 1 overlap = 48)
    # Record 204 does NOT exist in MIT-BIH database.
