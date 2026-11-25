import math
import numpy as np
import pytest

from dashboard_web.backend.app.signal_analysis import (
    compute_baseline,
    compute_r_amplitude_and_polarity,
    compute_qrs_width_half_amplitude,
    compute_qrs_duration_derivative,
    compute_area_asymmetry,
    compute_rhythm_indices,
    compute_signal_quality,
    analyze_waveform,
)


def test_baseline_computation():
    # 200 samples with first 20 having median 1.5
    w = np.zeros(200)
    w[:20] = [1.5] * 20
    assert pytest.approx(compute_baseline(w), abs=1e-5) == 1.5

    # Odd distribution in first 20 samples
    w2 = np.zeros(200)
    w2[:20] = np.arange(20)
    # median of 0..19 is 9.5
    assert pytest.approx(compute_baseline(w2), abs=1e-5) == 9.5


def test_r_amplitude_and_polarity():
    # Positive peak of height 2.5 above baseline 0.5
    w = np.full(200, 0.5)
    w[90] = 3.0
    res = compute_r_amplitude_and_polarity(w, r_peak_idx=90)
    assert pytest.approx(res["baseline"], abs=1e-5) == 0.5
    assert pytest.approx(res["r_amplitude"], abs=1e-5) == 2.5
    assert res["polarity"] == 1

    # Inverted (negative) peak
    w_neg = np.full(200, 0.0)
    w_neg[90] = -1.8
    res_neg = compute_r_amplitude_and_polarity(w_neg, r_peak_idx=90)
    assert pytest.approx(res_neg["r_amplitude"], abs=1e-5) == 1.8
    assert res_neg["polarity"] == -1


def test_half_amplitude_qrs_width_synthetic_triangle():
    """Verify half-amplitude width on an exact synthetic symmetric triangle."""
    fs = 360.0
    w = np.zeros(200)
    r_peak = 90
    peak_amp = 2.0

    # Build linear triangle:
    # 80 -> 0.0, 90 -> 2.0, 100 -> 0.0
    # Half-amplitude is 1.0: reached at 85 on left, 95 on right.
    for i in range(80, 91):
        w[i] = (i - 80) * (peak_amp / 10.0)
    for j in range(91, 101):
        w[j] = (100 - j) * (peak_amp / 10.0)

    res = compute_qrs_width_half_amplitude(w, r_peak_idx=r_peak, fs=fs)
    assert res["method"] == "R-wave half-amplitude width (FWHM)"
    # Width in samples should be 10.0 (95.0 - 85.0)
    assert pytest.approx(res["qrs_width_samples"], abs=1e-3) == 10.0
    # Width in ms: (10 / 360) * 1000 = 27.777... ms
    expected_ms = (10.0 / 360.0) * 1000.0
    assert pytest.approx(res["qrs_width_ms"], abs=1e-3) == expected_ms


def test_area_asymmetry_symmetric_and_skewed():
    w_sym = np.zeros(200)
    # Symmetric pulse about index 90
    for offset in range(1, 15):
        val = 15.0 - offset
        w_sym[90 - offset] = val
        w_sym[90 + offset] = val
    w_sym[90] = 20.0

    res_sym = compute_area_asymmetry(w_sym, r_peak_idx=90)
    assert pytest.approx(res_sym["area_asymmetry"], abs=1e-4) == 0.0

    # Skewed pulse: larger area to the right
    w_skew = np.zeros(200)
    w_skew[90] = 10.0
    w_skew[88:90] = 2.0  # left area ~ 4
    w_skew[91:105] = 5.0  # right area ~ 70
    res_skew = compute_area_asymmetry(w_skew, r_peak_idx=90)
    assert res_skew["area_asymmetry"] > 0.5


def test_rhythm_indices_exact_math():
    fs = 360.0
    # 1. Heart rate: rr_prev = 360 samples -> HR = 60 bpm
    res1 = compute_rhythm_indices(rr_prev=360.0, rr_next=180.0, rr_local=360.0, fs=fs)
    assert pytest.approx(res1["hr_prev_bpm"], abs=1e-3) == 60.0
    assert pytest.approx(res1["hr_next_bpm"], abs=1e-3) == 120.0
    assert pytest.approx(res1["prematurity_index"], abs=1e-3) == 1.0
    # PR = 180 / 360 = 0.5, SR = (360 + 180) / (2 * 360) = 540 / 720 = 0.75
    assert pytest.approx(res1["pause_ratio_PR"], abs=1e-3) == 0.5
    assert pytest.approx(res1["pair_sum_ratio_SR"], abs=1e-3) == 0.75
    assert pytest.approx(res1["compensatory_pause_ratio"], abs=1e-3) == 0.75
    assert "Phase 2 offline" in res1["cpr_note"]

    # 2. Phase 4 causal (no rr_next): CPR and PR should be None
    res2 = compute_rhythm_indices(rr_prev=270.0, rr_next=None, rr_local=300.0, fs=fs)
    assert pytest.approx(res2["prematurity_index"], abs=1e-3) == 0.9
    assert res2["pause_ratio_PR"] is None
    assert res2["pair_sum_ratio_SR"] is None
    assert res2["compensatory_pause_ratio"] is None
    assert "Phase 4 causal" in res2["cpr_note"]


def test_qrs_duration_derivative_synthetic_gaussian():
    """Verify derivative-based QRS duration on synthetic Gaussian QRS."""
    fs = 360.0
    t = np.arange(200) / fs
    r_idx = 90
    t0 = r_idx / fs
    # Gaussian peak with sigma ~ 17 ms (FWHM ~ 40 ms, base duration ~ 80 ms)
    sigma = 0.017
    gaussian = 2.0 * np.exp(-((t - t0) ** 2) / (2 * sigma**2))

    res = compute_qrs_duration_derivative(gaussian, r_peak_idx=r_idx, fs=fs)
    assert res["status"] == "available"
    assert res["qrs_duration_ms"] is not None
    # 80 ms at 360 Hz is ~28.8 samples; verify duration is within 80 ms +/- 15 ms
    assert 60.0 <= res["qrs_duration_ms"] <= 110.0
    assert res["onset_sample"] < r_idx < res["offset_sample"]


def test_qrs_duration_derivative_phase4_causal():
    """Verify Phase 4 causal window where R is at sample 199 (end of window)."""
    fs = 360.0
    w = np.zeros(200)
    w[199] = 2.0
    w[195:199] = np.linspace(0.5, 1.8, 4)

    res = compute_qrs_duration_derivative(w, r_peak_idx=199, fs=fs)
    assert res["status"] == "not available (window ends at R)"
    assert res["qrs_duration_ms"] is None
    assert res["offset_sample"] is None
    assert res["onset_sample"] is not None


def test_qrs_duration_derivative_flat_and_noise():
    """Verify derivative-based QRS duration on flat signal and high noise."""
    fs = 360.0
    # Flat signal
    flat = np.ones(200)
    res_flat = compute_qrs_duration_derivative(flat, r_peak_idx=90, fs=fs)
    assert res_flat["status"] == "available"
    assert res_flat["qrs_duration_ms"] >= 0.0

    # High frequency noise
    np.random.seed(42)
    noise = np.random.normal(0, 1, 200)
    res_noise = compute_qrs_duration_derivative(noise, r_peak_idx=90, fs=fs)
    assert res_noise["status"] == "available"
    assert res_noise["qrs_duration_ms"] is not None


def test_signal_quality_flatline_artifact():
    # Constant flatline -> f_flat = 1.0 -> Q = 0.0 -> INCONCLUSIVE
    flat = np.full(200, 1.25)
    q = compute_signal_quality(flat)
    assert q["f_flat"] == 1.0
    assert q["quality_score"] == 0.0
    assert q["is_inconclusive"] is True
    assert "Flatline" in q["inconclusive_reason"]


def test_signal_quality_clipping_artifact():
    # Square saturated rail across the whole window
    rail = np.zeros(200)
    rail[:80] = 5.0
    rail[100:] = 5.0
    rail[85:95] = 5.0
    q = compute_signal_quality(rail)
    assert q["f_clip"] >= 0.5
    assert q["quality_score"] < 0.5
    assert q["is_inconclusive"] is True


def test_signal_quality_hf_noise_artifact():
    # Pure 60 Hz sine wave (fs=360 Hz)
    fs = 360.0
    t = np.arange(200) / fs
    hf_signal = np.sin(2 * np.pi * 60.0 * t)
    q = compute_signal_quality(hf_signal, fs=fs)
    assert q["f_noise"] == 1.0
    assert q["quality_score"] == 0.0
    assert q["is_inconclusive"] is True
    assert "noise" in q["inconclusive_reason"].lower()


def test_signal_quality_clean_signal():
    # Clean 1.5 Hz sine wave
    fs = 360.0
    t = np.arange(200) / fs
    clean_signal = np.sin(2 * np.pi * 1.5 * t)
    q = compute_signal_quality(clean_signal, fs=fs)
    assert q["quality_score"] >= 0.5
    assert q["is_inconclusive"] is False
    assert "Acceptable" in q["inconclusive_reason"]


def test_full_analyze_waveform_pipeline():
    fs = 360.0
    t = np.arange(200) / fs
    wave = list(np.sin(2 * np.pi * 1.5 * t))
    wave[90] = 3.0  # R peak

    res = analyze_waveform(
        waveform=wave,
        rr_prev=300.0,
        rr_next=300.0,
        rr_local=300.0,
        experiment="phase2_offline",
        fs=fs,
    )
    assert "r_amplitude" in res
    assert "qrs_width_ms" in res
    assert "area_asymmetry" in res
    assert "hr_prev_bpm" in res
    assert "quality" in res
    assert res["quality"]["is_inconclusive"] is False
