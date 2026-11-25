import math
from typing import Any
import numpy as np
from scipy.signal import butter, filtfilt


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


def filter_bandpass_qrs(
    waveform: np.ndarray, fs: float = 360.0, low: float = 0.5, high: float = 40.0
) -> np.ndarray:
    """Zero-phase Butterworth bandpass filter (0.5 - 40 Hz) for QRS boundary detection."""
    w = np.asarray(waveform, dtype=np.float64)
    nyq = 0.5 * fs
    low_norm = max(1e-4, low / nyq)
    high_norm = min(0.9999, high / nyq)
    b, a = butter(N=2, Wn=[low_norm, high_norm], btype="bandpass")
    padlen = min(30, len(w) - 1)
    return filtfilt(b, a, w, padlen=padlen)


def compute_qrs_duration_derivative(
    waveform: np.ndarray, r_peak_idx: int = 90, fs: float = 360.0
) -> dict[str, Any]:
    """Estimates QRS complex duration and boundaries using a derivative threshold method.

    Algorithm (CR-08):
    1. Filter window with 0.5-40 Hz zero-phase bandpass filter.
    2. Compute absolute first derivative |dx/dt|.
    3. Find maximum slope in the search interval [R - 150 ms .. R + 150 ms].
    4. Threshold = 10% of max slope.
    5. Onset = last sample before R where slope < threshold.
    6. Offset = first sample after R where slope < threshold.
    7. For Phase 4 causal window (where window ends at R, r_peak_idx >= n - 2),
       offset and duration are not computable; mark 'not available (window ends at R)'.
    """
    w = np.asarray(waveform, dtype=np.float64)
    n = len(w)
    r_idx = min(max(0, r_peak_idx), n - 1)

    half_span_samples = int(round(0.150 * fs))  # 54 samples for 150 ms at 360 Hz
    search_start = max(0, r_idx - half_span_samples)

    # For Phase 4 causal window where R is at the end of the window:
    if r_idx >= n - 2:
        filtered = filter_bandpass_qrs(w, fs=fs)
        slope = np.abs(np.gradient(filtered) * fs)
        max_slope = float(np.max(slope[search_start:n])) if n > search_start else 1.0
        thresh = 0.10 * max_slope

        idx_left_max = search_start + int(np.argmax(slope[search_start:r_idx])) if r_idx > search_start else search_start
        onset_sample = search_start
        for i in range(idx_left_max, search_start - 1, -1):
            if slope[i] < thresh:
                onset_sample = i
                break

        return {
            "qrs_duration_ms": None,
            "qrs_duration_samples": None,
            "onset_sample": float(onset_sample),
            "offset_sample": None,
            "method": "derivative threshold (10% max slope)",
            "max_slope": max_slope,
            "status": "not available (window ends at R)",
        }

    search_end = min(n, r_idx + half_span_samples + 1)
    filtered = filter_bandpass_qrs(w, fs=fs)
    slope = np.abs(np.gradient(filtered) * fs)

    max_slope = float(np.max(slope[search_start:search_end])) if search_end > search_start else 1.0
    thresh = 0.10 * max_slope

    # Scan left from left steepest slope for onset: last sample before R where slope < thresh
    idx_left_max = search_start + int(np.argmax(slope[search_start:r_idx])) if r_idx > search_start else search_start
    onset_sample = search_start
    for i in range(idx_left_max, search_start - 1, -1):
        if slope[i] < thresh:
            onset_sample = i
            break

    # Scan right from right steepest slope for offset: first sample after R where slope < thresh
    idx_right_max = r_idx + int(np.argmax(slope[r_idx:search_end])) if search_end > r_idx else r_idx
    offset_sample = min(n - 1, search_end - 1)
    for j in range(idx_right_max, min(n, search_end)):
        if slope[j] < thresh:
            offset_sample = j
            break

    duration_samples = max(0, offset_sample - onset_sample)
    duration_ms = (duration_samples / fs) * 1000.0

    return {
        "qrs_duration_ms": float(duration_ms),
        "qrs_duration_samples": float(duration_samples),
        "onset_sample": float(onset_sample),
        "offset_sample": float(offset_sample),
        "method": "derivative threshold (10% max slope)",
        "max_slope": max_slope,
        "status": "available",
    }


def compute_qrs_width_half_amplitude(
    waveform: np.ndarray, r_peak_idx: int = 90, fs: float = 360.0
) -> dict[str, Any]:
    """Calculates R-wave half-amplitude width (FWHM) after baseline subtraction.

    Method: R-wave half-amplitude width (FWHM) with linear sub-sample crossing interpolation.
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
            "qrs_fwhm_ms": 0.0,
            "qrs_fwhm_samples": 0.0,
            "method": "R-wave half-amplitude width (FWHM)",
            "left_crossing_sample": float(r_idx),
            "right_crossing_sample": float(r_idx),
            "status": "available",
        }

    half_amp = 0.5 * peak
    n = len(dev)

    # 1. Scan leftwards from peak for half-amplitude crossing
    left_sample = float(r_idx)
    for i in range(r_idx, 0, -1):
        if (peak > 0 and dev[i - 1] <= half_amp) or (peak < 0 and dev[i - 1] >= half_amp):
            d_prev, d_curr = dev[i - 1], dev[i]
            denom = d_curr - d_prev
            frac = (d_curr - half_amp) / denom if abs(denom) > 1e-9 else 0.5
            left_sample = float(i - frac)
            break
        if i == 1:
            left_sample = 0.0

    # 2. Scan rightwards from peak for half-amplitude crossing
    # If Phase 4 (r_idx >= n - 2), right crossing is not available
    if r_idx >= n - 2:
        return {
            "qrs_width_ms": 0.0,
            "qrs_width_samples": 0.0,
            "qrs_fwhm_ms": None,
            "qrs_fwhm_samples": None,
            "method": "R-wave half-amplitude width (FWHM)",
            "left_crossing_sample": left_sample,
            "right_crossing_sample": None,
            "status": "not available (window ends at R)",
        }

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
        "qrs_fwhm_ms": float(width_ms),
        "qrs_fwhm_samples": float(width_samples),
        "method": "R-wave half-amplitude width (FWHM)",
        "left_crossing_sample": left_sample,
        "right_crossing_sample": right_sample,
        "status": "available",
    }


def compute_area_asymmetry(
    waveform: np.ndarray, r_peak_idx: int = 90
) -> dict[str, Any]:
    """Computes area asymmetry (A_right - A_left) / (A_right + A_left) of |x - baseline| about the R-peak."""
    w = np.asarray(waveform, dtype=np.float64)
    baseline = compute_baseline(w)
    rectified = np.abs(w - baseline)
    r_idx = min(max(0, r_peak_idx), len(w) - 1)

    # If Phase 4 window ends at R, right area is empty:
    if r_idx >= len(w) - 2:
        return {
            "area_asymmetry": None,
            "area_left": float(np.sum(rectified[:r_idx])),
            "area_right": None,
            "status": "not available (window ends at R)",
        }

    a_left = float(np.sum(rectified[:r_idx]))
    a_right = float(np.sum(rectified[r_idx + 1 :]))
    denom = a_left + a_right

    asymmetry = float((a_right - a_left) / denom) if denom > 1e-9 else 0.0

    return {
        "area_asymmetry": asymmetry,
        "area_left": a_left,
        "area_right": a_right,
        "status": "available",
    }


def compute_rhythm_indices(
    rr_prev: float,
    rr_next: float | None,
    rr_local: float,
    fs: float = 360.0,
) -> dict[str, Any]:
    """Calculates instantaneous heart rate, prematurity index, pause ratio PR, and pair-sum ratio SR (CR-09)."""
    hr_prev = float(60.0 * fs / rr_prev) if rr_prev > 0 else 0.0
    hr_next = float(60.0 * fs / rr_next) if (rr_next is not None and rr_next > 0) else None

    pi = float(rr_prev / rr_local) if rr_local > 0 else 1.0

    if rr_next is not None and rr_next > 0 and rr_local > 0:
        pr = float(rr_next / rr_local)
        sr = float((rr_prev + rr_next) / (2.0 * rr_local))
        # Descriptive pattern labels (heuristic, not tuned):
        if pi < 0.85 and pr > 1.15 and (0.9 <= sr <= 1.1):
            pattern = "pattern consistent with a compensatory pause"
        elif pi < 0.85 and sr < 0.9:
            pattern = "pattern consistent with a reset rhythm"
        else:
            pattern = "normal or regular rhythm pattern"
        pause_note = "Phase 2 offline: evaluated with future RR."
    else:
        pr = None
        sr = None
        pattern = "not available (window ends at R, no future RR)"
        pause_note = "Phase 4 causal: pause metrics omitted (no future RR context)."

    # Irregularity I = min(1, max(|ln(prev_ratio)|, |ln(next_ratio)|) / ln(1.5))
    ratio_prev = max(rr_prev / max(rr_local, 1e-6), 1e-6)
    dev_prev = abs(math.log(ratio_prev))
    if rr_next is not None and rr_next > 0 and rr_local > 0:
        ratio_next = max(rr_next / max(rr_local, 1e-6), 1e-6)
        dev_next = abs(math.log(ratio_next))
        max_dev = max(dev_prev, dev_next)
    else:
        max_dev = dev_prev
    irregularity = float(min(1.0, max_dev / math.log(1.5)))

    return {
        "hr_prev_bpm": hr_prev,
        "hr_next_bpm": hr_next,
        "prematurity_index": pi,
        "pause_ratio_PR": pr,
        "pair_sum_ratio_SR": sr,
        "pause_pattern_label": pattern,
        "irregularity_I": irregularity,
        "pause_note": pause_note,
        # Backward compatibility aliases:
        "compensatory_pause_ratio": sr,
        "cpr_note": pause_note,
    }


def compute_signal_quality(
    waveform: np.ndarray, fs: float = 360.0, r_peak_idx: int = 90
) -> dict[str, Any]:
    """Assesses signal quality Q in [0, 1] based on quantization-aware flatline, clipping, and HF noise (CR-10)."""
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
            "longest_flat_run": 0,
        }

    w_min = float(np.min(w))
    w_max = float(np.max(w))
    span = w_max - w_min

    # 1. Quantization-aware flatline metric:
    # L_run = longest run of consecutive samples with |dx| < 0.5% of (max - min)
    # L_ok = round(0.05 * fs) = 18 samples (50 ms)
    # f_flat = max(0, (L_run - L_ok) / (N - L_ok))
    l_ok = int(round(0.05 * fs))  # 18 samples at 360 Hz

    if span < 1e-5:
        f_flat = 1.0
        longest_run = n
        run_samples = n
    else:
        dx = np.abs(np.diff(w))
        flat_threshold = 0.005 * span
        is_flat_step = dx < flat_threshold

        longest_run = 0
        current_run = 0
        for step in is_flat_step:
            if step:
                current_run += 1
                if current_run > longest_run:
                    longest_run = current_run
            else:
                current_run = 0

        run_samples = longest_run + 1 if longest_run > 0 else 0
        if run_samples > l_ok and n > l_ok:
            f_flat = float(max(0.0, (run_samples - l_ok) / (n - l_ok)))
        else:
            f_flat = 0.0

    # 2. Clipping fraction: samples outside R-peak within 0.1% of min or max
    if span > 1e-5:
        mask = np.ones(n, dtype=bool)
        r_start = max(0, r_peak_idx - 5)
        r_end = min(n, r_peak_idx + 6)
        mask[r_start:r_end] = False

        near_max = w[mask] >= (w_max - 0.001 * span)
        near_min = w[mask] <= (w_min + 0.001 * span)
        f_clip = float(np.mean(near_max | near_min))
    else:
        f_clip = 1.0

    # 3. High-Frequency Noise (> 40 Hz) via FFT
    fft_vals = np.fft.rfft(w)
    fft_freqs = np.fft.rfftfreq(n, d=1.0 / fs)
    power = np.abs(fft_vals) ** 2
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
            reason = f"Flatline artifact detected ({round(f_flat * 100, 1)}% flat samples, longest run {run_samples} samples)."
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
        "longest_flat_run": longest_run,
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
    qrs_duration = compute_qrs_duration_derivative(w, r_peak_idx=r_peak_idx, fs=fs)
    qrs_fwhm = compute_qrs_width_half_amplitude(w, r_peak_idx=r_peak_idx, fs=fs)
    asym = compute_area_asymmetry(w, r_peak_idx=r_peak_idx)
    rhythm = compute_rhythm_indices(rr_prev, rr_next, rr_local, fs=fs)
    quality = compute_signal_quality(w, fs=fs, r_peak_idx=r_peak_idx)

    # Use derivative QRS duration if available, else fallback to FWHM
    effective_qrs_ms = (
        qrs_duration["qrs_duration_ms"]
        if qrs_duration["qrs_duration_ms"] is not None
        else (qrs_fwhm["qrs_fwhm_ms"] or 0.0)
    )

    return {
        "r_amplitude": r_amp["r_amplitude"],
        "polarity": r_amp["polarity"],
        "baseline": r_amp["baseline"],
        "qrs_duration_ms": qrs_duration["qrs_duration_ms"],
        "qrs_duration_samples": qrs_duration["qrs_duration_samples"],
        "qrs_onset_sample": qrs_duration["onset_sample"],
        "qrs_offset_sample": qrs_duration["offset_sample"],
        "qrs_duration_status": qrs_duration["status"],
        "qrs_fwhm_ms": qrs_fwhm["qrs_fwhm_ms"],
        "qrs_fwhm_samples": qrs_fwhm["qrs_fwhm_samples"],
        "qrs_fwhm_left_sample": qrs_fwhm["left_crossing_sample"],
        "qrs_fwhm_right_sample": qrs_fwhm["right_crossing_sample"],
        "qrs_width_ms": effective_qrs_ms,
        "qrs_method": qrs_duration["method"],
        "area_asymmetry": asym["area_asymmetry"],
        "area_asymmetry_status": asym["status"],
        "hr_prev_bpm": rhythm["hr_prev_bpm"],
        "hr_next_bpm": rhythm["hr_next_bpm"],
        "prematurity_index": rhythm["prematurity_index"],
        "pause_ratio_PR": rhythm["pause_ratio_PR"],
        "pair_sum_ratio_SR": rhythm["pair_sum_ratio_SR"],
        "pause_pattern_label": rhythm["pause_pattern_label"],
        "irregularity_I": rhythm["irregularity_I"],
        "compensatory_pause_ratio": rhythm["compensatory_pause_ratio"],
        "cpr_note": rhythm["cpr_note"],
        "quality": quality,
    }
