from typing import Any
import numpy as np


def compute_baseline(waveform: np.ndarray) -> float:
    """Baseline computed as median of first 20 samples of the window."""
    w = np.asarray(waveform, dtype=np.float64)
    prefix_len = min(20, len(w))
    return float(np.median(w[:prefix_len])) if prefix_len > 0 else 0.0


def compute_r_amplitude_and_polarity(
    waveform: np.ndarray, r_peak_idx: int = 90
) -> dict[str, Any]:
    """Computes baseline, R peak amplitude, and polarity."""
    w = np.asarray(waveform, dtype=np.float64)
    baseline = compute_baseline(w)
    dev = w - baseline
    r_idx = min(max(0, r_peak_idx), len(w) - 1)
    peak_dev = float(dev[r_idx])
    polarity = 1 if peak_dev >= 0 else -1
    amplitude = float(abs(peak_dev))

    return {
        "baseline": baseline,
        "r_amplitude": amplitude,
        "polarity": polarity,
        "peak_deviation": peak_dev,
    }


def compute_qrs_width_half_amplitude(
    waveform: np.ndarray, r_peak_idx: int = 90, fs: float = 360.0
) -> dict[str, Any]:
    """Calculates QRS complex width at 50% amplitude after baseline subtraction.

    Method: half-amplitude width (with linear sub-sample crossing interpolation).
    """
    w = np.asarray(waveform, dtype=np.float64)
    baseline = compute_baseline(w)
    dev = w - baseline
    r_idx = min(max(0, r_peak_idx), len(w) - 1)
    peak = dev[r_idx]

    if abs(peak) < 1e-7:
        return {
            "qrs_width_ms": 0.0,
            "qrs_width_samples": 0.0,
            "method": "half-amplitude width",
            "left_crossing_sample": float(r_idx),
            "right_crossing_sample": float(r_idx),
        }

    half_amp = 0.5 * peak
    n = len(dev)

    # 1. Scan leftwards from peak for half-amplitude crossing
    left_sample = float(r_idx)
    for i in range(r_idx, 0, -1):
        # Peak positive: crossing when dev[i-1] <= half_amp <= dev[i]
        # Peak negative: crossing when dev[i-1] >= half_amp >= dev[i]
        if (peak > 0 and dev[i - 1] <= half_amp) or (peak < 0 and dev[i - 1] >= half_amp):
            d_prev, d_curr = dev[i - 1], dev[i]
            denom = d_curr - d_prev
            frac = (d_curr - half_amp) / denom if abs(denom) > 1e-9 else 0.5
            left_sample = float(i - frac)
            break
        if i == 1:
            left_sample = 0.0

    # 2. Scan rightwards from peak for half-amplitude crossing
    right_sample = float(r_idx)
    for j in range(r_idx, n - 1):
        if (peak > 0 and dev[j + 1] <= half_amp) or (peak < 0 and dev[j + 1] >= half_amp):
            d_curr, d_next = dev[j], dev[j + 1]
            denom = d_curr - d_next
            frac = (d_curr - half_amp) / denom if abs(denom) > 1e-9 else 0.5
            right_sample = float(j + frac)
            break
        if j == n - 2:
            right_sample = float(n - 1)

    width_samples = max(0.0, right_sample - left_sample)
    width_ms = (width_samples / fs) * 1000.0

    return {
        "qrs_width_ms": float(width_ms),
        "qrs_width_samples": float(width_samples),
        "method": "half-amplitude width",
        "left_crossing_sample": left_sample,
        "right_crossing_sample": right_sample,
    }


def compute_area_asymmetry(
    waveform: np.ndarray, r_peak_idx: int = 90
) -> dict[str, Any]:
    """Computes area asymmetry (A_right - A_left) / (A_right + A_left) of |x - baseline| about the R-peak."""
    w = np.asarray(waveform, dtype=np.float64)
    baseline = compute_baseline(w)
    rectified = np.abs(w - baseline)
    r_idx = min(max(0, r_peak_idx), len(w) - 1)

    # Exclude the exact R-peak center sample so symmetric pulses have equal area
    a_left = float(np.sum(rectified[:r_idx]))
    a_right = float(np.sum(rectified[r_idx + 1 :]))
    denom = a_left + a_right

    asymmetry = float((a_right - a_left) / denom) if denom > 1e-9 else 0.0

    return {
        "area_asymmetry": asymmetry,
        "area_left": a_left,
        "area_right": a_right,
    }



def compute_rhythm_indices(
    rr_prev: float,
    rr_next: float | None,
    rr_local: float,
    fs: float = 360.0,
) -> dict[str, Any]:
    """Calculates instantaneous heart rate, prematurity index, and compensatory pause ratio."""
    hr_prev = float(60.0 * fs / rr_prev) if rr_prev > 0 else 0.0
    hr_next = float(60.0 * fs / rr_next) if (rr_next is not None and rr_next > 0) else None

    pi = float(rr_prev / rr_local) if rr_local > 0 else 1.0

    if rr_next is not None and rr_next > 0 and rr_local > 0:
        cpr = float((rr_prev + rr_next) / (2.0 * rr_local))
        cpr_note = "Phase 2 offline: compensatory pause evaluated with future RR."
    else:
        cpr = None
        cpr_note = "Phase 4 causal: compensatory pause ratio omitted (no future RR context)."

    return {
        "hr_prev_bpm": hr_prev,
        "hr_next_bpm": hr_next,
        "prematurity_index": pi,
        "compensatory_pause_ratio": cpr,
        "cpr_note": cpr_note,
    }


def compute_signal_quality(
    waveform: np.ndarray, fs: float = 360.0, r_peak_idx: int = 90
) -> dict[str, Any]:
    """Assesses signal quality Q in [0, 1] based on flatline, clipping, and HF noise.

    Q = 1 - max(f_flat, f_clip, f_noise). If Q < 0.5: INCONCLUSIVE QUALITY.
    """
    w = np.asarray(waveform, dtype=np.float64)
    n = len(w)
    if n < 10:
        return {
            "quality_score": 0.0,
            "is_inconclusive": True,
            "inconclusive_reason": "Insufficient samples for quality assessment.",
            "f_flat": 1.0,
            "f_clip": 0.0,
            "f_noise": 0.0,
        }

    # 1. Flatline fraction: |dx| < 1e-6
    dx = np.abs(np.diff(w))
    f_flat = float(np.mean(dx < 1e-6))

    # 2. Clipping fraction: samples outside R-peak within 0.1% of min or max
    w_min = float(np.min(w))
    w_max = float(np.max(w))
    span = w_max - w_min
    if span > 1e-6:
        # Exclude +/- 5 samples around R-peak from clipping detector
        mask = np.ones(n, dtype=bool)
        r_start = max(0, r_peak_idx - 5)
        r_end = min(n, r_peak_idx + 6)
        mask[r_start:r_end] = False

        near_max = w[mask] >= (w_max - 0.001 * span)
        near_min = w[mask] <= (w_min + 0.001 * span)
        f_clip = float(np.mean(near_max | near_min))
    else:
        f_clip = 1.0  # Completely flat

    # 3. High-Frequency Noise (> 40 Hz) via FFT
    # Window length 200 at 360 Hz: Nyquist is 180 Hz. Frequency bin spacing = 360 / 200 = 1.8 Hz
    fft_vals = np.fft.rfft(w)
    fft_freqs = np.fft.rfftfreq(n, d=1.0 / fs)
    power = np.abs(fft_vals) ** 2

    # Skip DC component (index 0)
    ac_power = power[1:]
    total_energy = float(np.sum(ac_power))

    hf_mask = fft_freqs[1:] > 40.0
    hf_energy = float(np.sum(ac_power[hf_mask])) if total_energy > 1e-9 else 0.0

    hf_ratio = (hf_energy / total_energy) if total_energy > 1e-9 else 0.0
    f_noise = float(np.clip(hf_ratio / 0.3, 0.0, 1.0))

    # Composite Quality Score
    max_defect = max(f_flat, f_clip, f_noise)
    quality_score = float(np.clip(1.0 - max_defect, 0.0, 1.0))
    is_inconclusive = bool(quality_score < 0.5)

    if is_inconclusive:
        if f_flat == max_defect:
            reason = f"Flatline artifact detected ({round(f_flat * 100, 1)}% flat samples)."
        elif f_clip == max_defect:
            reason = f"Sensor clipping or rail saturation detected ({round(f_clip * 100, 1)}% clipped samples)."
        else:
            reason = f"High-frequency noise above 40 Hz exceeds tolerance (ratio: {round(hf_ratio, 3)})."
    else:
        reason = "Acceptable signal quality."

    return {
        "quality_score": quality_score,
        "is_inconclusive": is_inconclusive,
        "inconclusive_reason": reason,
        "f_flat": f_flat,
        "f_clip": f_clip,
        "f_noise": f_noise,
    }


def analyze_waveform(
    waveform: list[float],
    rr_prev: float,
    rr_next: float | None = None,
    rr_local: float | None = None,
    experiment: str = "phase2_offline",
    fs: float = 360.0,
) -> dict[str, Any]:
    """Executes full mathematical signal analysis on a single heartbeat window."""
    w = np.asarray(waveform, dtype=np.float64)
    r_peak_idx = 90 if experiment == "phase2_offline" else 199

    if rr_local is None or rr_local <= 0:
        rr_local = float((rr_prev + (rr_next or rr_prev)) / 2.0)

    r_amp = compute_r_amplitude_and_polarity(w, r_peak_idx=r_peak_idx)
    qrs = compute_qrs_width_half_amplitude(w, r_peak_idx=r_peak_idx, fs=fs)
    asym = compute_area_asymmetry(w, r_peak_idx=r_peak_idx)
    rhythm = compute_rhythm_indices(rr_prev, rr_next, rr_local, fs=fs)
    quality = compute_signal_quality(w, fs=fs, r_peak_idx=r_peak_idx)

    return {
        "r_amplitude": r_amp["r_amplitude"],
        "polarity": r_amp["polarity"],
        "baseline": r_amp["baseline"],
        "qrs_width_ms": qrs["qrs_width_ms"],
        "qrs_method": qrs["method"],
        "area_asymmetry": asym["area_asymmetry"],
        "hr_prev_bpm": rhythm["hr_prev_bpm"],
        "hr_next_bpm": rhythm["hr_next_bpm"],
        "prematurity_index": rhythm["prematurity_index"],
        "compensatory_pause_ratio": rhythm["compensatory_pause_ratio"],
        "cpr_note": rhythm["cpr_note"],
        "quality": quality,
    }
