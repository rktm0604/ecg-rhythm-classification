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
    """CR-01: Backend /api/phase2/predictions currently lacks server-side accuracy over all matching rows."""
    res = client.get("/api/phase2/predictions?model=Random+Forest&limit=10")
    assert res.status_code == 200
    data = res.json()
    assert "total_matching" in data
    # OBSERVED: No 'matching_accuracy' field in backend response; frontend computes it only over returned 'rows'
    # In Revision 2, backend must return accuracy computed over ALL matching rows, e.g. 94.44% for RF
    assert "matching_accuracy" not in data or data.get("matching_accuracy") is None


def test_reproduce_cr02_sample_beats_presets_duplicates():
    """CR-02: Preset sample beats in sample_beats.json contain duplicate S class and no true V class."""
    samples_file = REPO_ROOT / "dashboard_web" / "backend" / "sample_beats.json"
    with open(samples_file, "r") as f:
        samples = json.load(f)

    classes = [s["true_class"] for s in samples]
    # OBSERVED: Classes list has ['N', 'S', 'S', 'F', 'Q'] -> 'V' is absent, 'S' appears twice!
    assert classes.count("S") == 2
    assert "V" not in classes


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
    """CR-07: Morphology score M saturates to 1.000 for normal N beat due to reference stats mismatch."""
    samples_file = REPO_ROOT / "dashboard_web" / "backend" / "sample_beats.json"
    with open(samples_file, "r") as f:
        samples = json.load(f)

    normal_sample = next(s for s in samples if s["id"] == "sample-normal-213")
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
    # OBSERVED: For a normal N beat, morphology score M is saturated or excessively high (>= 0.8)
    assert morph["morphology_score"] >= 0.8


def test_reproduce_cr08_qrs_fwhm_underestimation():
    """CR-08: Current half-amplitude width (FWHM) measures ~22 ms, underestimating true QRS duration."""
    samples_file = REPO_ROOT / "dashboard_web" / "backend" / "sample_beats.json"
    with open(samples_file, "r") as f:
        samples = json.load(f)

    normal_sample = next(s for s in samples if s["id"] == "sample-normal-213")
    wave_analysis = analyze_waveform(
        waveform=normal_sample["waveform"],
        rr_prev=normal_sample["rr_prev"],
        rr_next=normal_sample.get("rr_next"),
        rr_local=normal_sample["rr_local"],
    )
    # OBSERVED: Half-amplitude width is only ~22.2 ms (8 samples at 360 Hz)
    assert wave_analysis["qrs_width_ms"] < 35.0
    # In Revision 2, a derivative-based QRS duration method (onset to offset) must be added.


def test_reproduce_cr09_cpr_metric_ambiguity():
    """CR-09: CPR = (rr_prev + rr_next) / (2 * rr_ref) is ~1.0 for BOTH regular rhythm
    and a full compensatory pause, so it cannot discriminate."""
    rr_ref = 280.0
    # Regular rhythm:
    rr_prev_reg, rr_next_reg = 280.0, 280.0
    cpr_reg = (rr_prev_reg + rr_next_reg) / (2 * rr_ref)

    # Full compensatory pause with premature beat:
    rr_prev_pvc, rr_next_pvc = 200.0, 360.0
    cpr_pvc = (rr_prev_pvc + rr_next_pvc) / (2 * rr_ref)

    # OBSERVED: Both yield identical 1.0! Cannot discriminate pause from regular rhythm.
    assert cpr_reg == pytest.approx(1.0)
    assert cpr_pvc == pytest.approx(1.0)
    # Required in Revision 2: Separate Pause Ratio PR = rr_next / rr_ref and Pair-sum Ratio SR = (rr_prev + rr_next) / (2 * rr_ref)


def test_reproduce_cr10_flatline_on_quantized_signal():
    """CR-10: Current flatline metric counts any consecutive equal samples, firing on quantized ECG data."""
    # Create clean sine signal quantized to integer steps (like ADC data)
    t = np.linspace(0, 1, 200)
    sig = np.round(10.0 * np.sin(2 * np.pi * 1.5 * t))  # rounded/quantized
    q_res = compute_signal_quality(sig.tolist(), fs=360.0)
    # OBSERVED: Discrete flat steps cause non-zero flatline fraction
    assert q_res["f_flat"] > 0.0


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
