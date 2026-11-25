"""
WAV Audio Intake, Resampling & ECG-Likeness Validation Engine.

Stateless processor for single-lead ECG audio files (16/24-bit PCM, 32-bit float).
Enforces:
- File size <= 10 MB
- Duration between 5.0 and 60.0 seconds
- Sample rate 100 Hz to 48,000 Hz
- Channels: 1 or 2 (channel 0 selected)
- Resampling to 360 Hz (MIT-BIH native rate)
- Heuristic ECG-likeness gate (spectral energy ratio, ZCR, physiological peak spacing)
"""

import io
from fractions import Fraction
from typing import Any
import numpy as np
import scipy.signal as signal
import soundfile as sf

from .errors import (
    FileTooLargeError,
    InvalidWavHeaderError,
    InvalidSampleRateError,
    DurationTooShortError,
    DurationTooLongError,
    SignalNotEcgError,
)
from .signal_analysis import filter_bandpass_qrs

MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
MIN_DURATION_SEC = 5.0
MAX_DURATION_SEC = 60.0
MIN_SAMPLE_RATE = 100
MAX_SAMPLE_RATE = 48000
TARGET_SAMPLE_RATE = 360


def evaluate_ecg_likeness(sig: np.ndarray, fs: float = float(TARGET_SAMPLE_RATE)) -> dict[str, Any]:
    """Evaluates whether the resampled 360 Hz audio signal has statistical and spectral properties of an ECG.

    Criteria:
    1. Band Energy Ratio: >= 50% of spectral energy must reside within [0.5, 40.0] Hz.
    2. Zero-Crossing Rate (ZCR): Mean-centered ZCR <= 0.15 (protects against speech/HF noise).
    3. Peak Count & Spacing: At least 3 peaks detected with physiological spacing (98 to 720 samples, 30-220 bpm).
    """
    n = len(sig)
    centered = sig - np.mean(sig)

    # 1. Spectral Energy Ratio in 0.5 - 40 Hz
    fft_vals = np.fft.rfft(centered)
    freqs = np.fft.rfftfreq(n, d=1.0 / fs)
    psd = np.abs(fft_vals) ** 2
    total_energy = float(np.sum(psd))

    if total_energy < 1e-12:
        return {
            "passed": False,
            "failed_checks": ["flat_signal_zero_energy"],
            "band_energy_ratio": 0.0,
            "zero_crossing_rate": 0.0,
            "detected_peak_count": 0,
            "median_peak_interval_samples": None,
            "details": "Audio signal has near-zero energy (flatline or digital silence).",
        }

    ecg_band_mask = (freqs >= 0.5) & (freqs <= 40.0)
    ecg_energy = float(np.sum(psd[ecg_band_mask]))
    band_energy_ratio = float(ecg_energy / total_energy) if total_energy > 0 else 0.0
    band_ok = band_energy_ratio >= 0.50

    # 2. Zero-Crossing Rate (ZCR)
    signs = np.sign(centered)
    signs[signs == 0] = 1
    zcr = float(np.mean(signs[:-1] != signs[1:]))
    zcr_ok = zcr <= 0.15

    # 3. Peak Detection & Physiological Spacing
    filt = filter_bandpass_qrs(sig, fs=fs)
    span = float(np.max(filt) - np.min(filt))

    failed_checks = []
    if not band_ok:
        failed_checks.append(f"low_band_energy_ratio ({band_energy_ratio:.3f} < 0.50)")
    if not zcr_ok:
        failed_checks.append(f"high_zero_crossing_rate ({zcr:.3f} > 0.15)")

    if span < 1e-4:
        peak_count = 0
        median_interval = None
        peaks_ok = False
        failed_checks.append("flat_amplitude_after_filtering")
    else:
        min_distance = int(round(0.272 * fs))  # 98 samples (220 bpm)
        prominence = 0.25 * span
        peaks, _ = signal.find_peaks(filt, distance=min_distance, prominence=prominence)
        peak_count = len(peaks)

        if peak_count >= 3:
            intervals = np.diff(peaks)
            median_interval = float(np.median(intervals))
            # 720 samples corresponds to 30 bpm
            peaks_ok = median_interval <= int(round(2.0 * fs))
            if not peaks_ok:
                failed_checks.append(f"slow_heart_rate_interval ({median_interval:.0f} > 720 samples)")
        else:
            median_interval = None
            peaks_ok = False
            failed_checks.append(f"insufficient_physiological_peaks ({peak_count} detected, minimum 3 required)")

    passed = len(failed_checks) == 0

    # Flatline and clipping fractions for Step 2 gauges
    diffs = np.abs(np.diff(sig)) if n > 1 else np.array([0.0])
    flatline_fraction = float(np.mean(diffs < 1e-6)) if len(diffs) > 0 else 0.0
    max_abs = float(np.max(np.abs(sig))) if n > 0 else 0.0
    clipping_fraction = (
        float(np.mean(np.abs(sig) >= 0.99 * max_abs)) if max_abs >= 0.95 else 0.0
    )

    return {
        "passed": passed,
        "failed_checks": failed_checks,
        "band_energy_ratio": band_energy_ratio,
        "zero_crossing_rate": zcr,
        "detected_peak_count": peak_count,
        "median_peak_interval_samples": median_interval,
        "flatline_fraction": round(flatline_fraction, 4),
        "clipping_fraction": round(clipping_fraction, 4),
        "details": "Signal passed heuristic ECG-likeness validation." if passed else "Signal failed ECG-likeness validation.",
    }


def resample_to_360(sig: np.ndarray, orig_fs: int) -> np.ndarray:
    """Resamples input 1D signal to 360 Hz target rate using polyphase filtering."""
    if orig_fs == TARGET_SAMPLE_RATE:
        return sig.astype(np.float64)

    frac = Fraction(TARGET_SAMPLE_RATE, orig_fs).limit_denominator(1000)
    up = frac.numerator
    down = frac.denominator

    resampled = signal.resample_poly(sig, up, down)
    expected_len = int(round(len(sig) * float(TARGET_SAMPLE_RATE) / float(orig_fs)))

    # Ensure length matches expected within 1 sample
    if len(resampled) > expected_len:
        resampled = resampled[:expected_len]
    elif len(resampled) < expected_len:
        pad_width = expected_len - len(resampled)
        resampled = np.pad(resampled, (0, pad_width), mode="edge")

    return resampled.astype(np.float64)


def _parse_bit_depth(subtype: str) -> int:
    mapping = {
        "PCM_U8": 8,
        "PCM_S8": 8,
        "PCM_16": 16,
        "PCM_24": 24,
        "PCM_32": 32,
        "FLOAT": 32,
        "DOUBLE": 64,
    }
    return mapping.get(subtype, 16)


def validate_and_decode_wav(
    file_bytes: bytes,
    filename: str = "uploaded.wav",
    max_size_bytes: int = MAX_FILE_SIZE_BYTES,
    channel: int = 0,
    invert_polarity: bool = False,
    fs_override: int | None = None,
) -> dict[str, Any]:
    """Stateless decoding, validation, and resampling of uploaded WAV audio bytes."""
    # 1. Size Check
    if len(file_bytes) > max_size_bytes:
        raise FileTooLargeError(
            f"File size ({len(file_bytes):,} bytes) exceeds 10 MB maximum limit.",
            details={"file_size_bytes": len(file_bytes), "max_size_bytes": max_size_bytes},
        )

    # 2. Decode WAV Header & Payload
    try:
        info = sf.info(io.BytesIO(file_bytes))
        bit_depth = _parse_bit_depth(info.subtype)
        data, header_fs = sf.read(io.BytesIO(file_bytes), always_2d=True)
    except Exception as exc:
        raise InvalidWavHeaderError(
            f"Could not read audio file '{filename}'. Ensure it is a valid WAV recording: {exc}",
            details={"filename": filename, "error": str(exc)},
        )

    channels = data.shape[1]
    if channels < 1:
        raise InvalidWavHeaderError("WAV file contains no audio channels.")

    if channel < 0 or channel >= channels:
        raise InvalidWavHeaderError(
            f"Requested channel {channel} is out of range (file has {channels} channel(s))."
        )

    raw_signal = data[:, channel].astype(np.float64)
    orig_fs = int(fs_override) if fs_override is not None else int(header_fs)

    # Polarity auto-suggestion on raw signal before user inversion
    centered_raw = raw_signal - np.mean(raw_signal)
    pos_max = float(np.max(centered_raw)) if len(centered_raw) > 0 else 0.0
    neg_max = float(np.abs(np.min(centered_raw))) if len(centered_raw) > 0 else 0.0
    suggested_invert = bool(neg_max > 1.3 * pos_max and neg_max > 1e-4)

    if invert_polarity:
        raw_signal = -raw_signal

    # 3. Sample Rate Validation
    if orig_fs < MIN_SAMPLE_RATE or orig_fs > MAX_SAMPLE_RATE:
        raise InvalidSampleRateError(
            f"Sample rate {orig_fs} Hz is outside supported range ({MIN_SAMPLE_RATE} Hz to {MAX_SAMPLE_RATE} Hz).",
            details={"sample_rate": orig_fs, "min_rate": MIN_SAMPLE_RATE, "max_rate": MAX_SAMPLE_RATE},
        )

    # 4. Duration Validation
    num_samples_orig = len(raw_signal)
    duration_sec = float(num_samples_orig / orig_fs)

    if duration_sec < MIN_DURATION_SEC:
        raise DurationTooShortError(
            f"Recording duration ({duration_sec:.2f}s) is shorter than minimum required {MIN_DURATION_SEC:.1f} seconds.",
            details={"duration_seconds": duration_sec, "min_duration_seconds": MIN_DURATION_SEC},
        )
    if duration_sec > MAX_DURATION_SEC:
        raise DurationTooLongError(
            f"Recording duration ({duration_sec:.2f}s) exceeds maximum allowed {MAX_DURATION_SEC:.1f} seconds.",
            details={"duration_seconds": duration_sec, "max_duration_seconds": MAX_DURATION_SEC},
        )

    # 5. Resample to 360 Hz
    resampled_signal = resample_to_360(raw_signal, orig_fs)
    num_samples_resampled = len(resampled_signal)

    # 6. Evaluate Heuristic ECG-Likeness Gate
    ecg_likeness = evaluate_ecg_likeness(resampled_signal, fs=float(TARGET_SAMPLE_RATE))
    if not ecg_likeness["passed"]:
        failed_summary = "; ".join(ecg_likeness["failed_checks"])
        raise SignalNotEcgError(
            f"Audio does not appear to be an ECG recording. Failed checks: {failed_summary}.",
            details={
                **ecg_likeness,
                "original_sample_rate": orig_fs,
                "header_sample_rate": int(header_fs),
                "channels": channels,
                "selected_channel": channel,
                "bit_depth": bit_depth,
                "original_duration_seconds": round(duration_sec, 3),
                "num_samples_original": num_samples_orig,
                "polarity_inverted": invert_polarity,
                "suggested_invert_polarity": suggested_invert,
            },
        )

    return {
        "valid": True,
        "filename": filename,
        "original_sample_rate": orig_fs,
        "header_sample_rate": int(header_fs),
        "target_sample_rate": TARGET_SAMPLE_RATE,
        "original_duration_seconds": round(duration_sec, 3),
        "channels": channels,
        "selected_channel": channel,
        "bit_depth": bit_depth,
        "polarity_inverted": invert_polarity,
        "suggested_invert_polarity": suggested_invert,
        "num_samples_original": num_samples_orig,
        "num_samples_resampled": num_samples_resampled,
        "ecg_likeness": ecg_likeness,
        "resampled_signal_array": resampled_signal,
        "resampled_signal": [round(float(v), 5) for v in resampled_signal],
    }
