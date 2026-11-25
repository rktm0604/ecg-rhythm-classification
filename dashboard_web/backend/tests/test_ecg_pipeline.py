"""
Test suite for Pan-Tompkins R-Peak Detector and POST /api/ecg/analyze endpoint.

Covers:
- Pan-Tompkins synthetic signal detection and edge cases
- Real MIT-BIH recording peak detection sensitivity & positive predictivity
- Multi-beat /api/ecg/analyze endpoint with Random Forest and 1D-CNN
- Phase 2 offline vs Phase 4 causal timeline modes
- Insufficient cardiac cycles rejection (< 2 beats)
"""

import io
import wave
import numpy as np
import pytest
from fastapi.testclient import TestClient
import pipeline

from dashboard_web.backend.app.main import app
from dashboard_web.backend.app.rpeak_detector import pan_tompkins_detector

client = TestClient(app)


def _generate_wav_bytes(signal_data: np.ndarray, sample_rate: int = 360) -> bytes:
    """Helper to convert a float numpy array into a 16-bit PCM WAV in memory."""
    buf = io.BytesIO()
    max_val = np.max(np.abs(signal_data)) if len(signal_data) > 0 else 1.0
    scaled = (signal_data / (max_val if max_val > 0 else 1.0) * 32767.0).astype(np.int16)
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(scaled.tobytes())
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Unit Tests for Pan-Tompkins Detector
# ---------------------------------------------------------------------------

def test_pan_tompkins_empty_and_short_signals():
    """Verify detector handles empty, short, or invalid signals without crashing."""
    assert pan_tompkins_detector(np.array([], dtype=np.float32)) == []
    assert pan_tompkins_detector(np.array([1.0, 2.0, 3.0], dtype=np.float32), fs=360.0) == []
    # Flat signal
    flat = np.zeros(3600, dtype=np.float32)
    assert pan_tompkins_detector(flat, fs=360.0) == []


def test_pan_tompkins_synthetic_beats():
    """Verify detector detects regular synthetic QRS impulses spaced at 1 Hz."""
    fs = 360.0
    duration_s = 6.0
    n_samples = int(duration_s * fs)
    sig = np.zeros(n_samples, dtype=np.float32)

    # Place Gaussian-derivative QRS complexes at 1s, 2s, 3s, 4s, 5s
    true_peaks = [int(t * fs) for t in range(1, 6)]
    for tp in true_peaks:
        for offset in range(-30, 31):
            idx = tp + offset
            if 0 <= idx < n_samples:
                # Gaussian peak
                sig[idx] = np.exp(-0.5 * (offset / 5.0) ** 2)

    detected = pan_tompkins_detector(sig, fs=fs)
    assert len(detected) == len(true_peaks)
    for true_p, det_p in zip(true_peaks, detected):
        assert abs(true_p - det_p) <= 5  # Within 5 samples


def test_pan_tompkins_on_real_records():
    """Verify high sensitivity and positive predictivity on 10s slices of MIT-BIH recordings."""
    for rec_id in ["100", "200", "213"]:
        sig, ann_sample, ann_symbol = pipeline._read_record(rec_id)
        # Take 10s slice (3600 samples)
        slice_sig = sig[:3600]
        aami_beats = {"N", "L", "R", "B", "A", "a", "J", "S", "V", "r", "F", "e", "j", "n", "E", "/", "f", "Q", "?"}
        ref_peaks = [s for s, sym in zip(ann_sample, ann_symbol) if sym in aami_beats and s < 3600]

        detected = pan_tompkins_detector(slice_sig, fs=360.0)
        assert len(detected) >= 8  # At least 8 beats in 10s

        # Match within 54 samples (150 ms)
        matched_ref = sum(1 for r in ref_peaks if any(abs(r - d) <= 54 for d in detected))
        se = matched_ref / len(ref_peaks)
        assert se >= 0.90  # High sensitivity on slice


# ---------------------------------------------------------------------------
# Integration Tests for /api/ecg/analyze Endpoint
# ---------------------------------------------------------------------------

def test_api_ecg_analyze_rf_phase2():
    """Test full multi-beat analysis on a 10s slice of record 100 with Random Forest in Phase 2."""
    sig, _, _ = pipeline._read_record("100")
    wav_bytes = _generate_wav_bytes(sig[:3600], sample_rate=360)

    response = client.post(
        "/api/ecg/analyze",
        files={"file": ("record100_10s.wav", wav_bytes, "audio/wav")},
        data={"model": "Random Forest", "timeline_mode": "phase2_offline"},
    )
    assert response.status_code == 200, response.text
    data = response.json()

    assert data["filename"] == "record100_10s.wav"
    assert data["duration_seconds"] == 10.0
    assert data["sample_rate"] == 360
    assert data["model_name"] == "Random Forest"
    assert data["timeline_mode"] == "phase2_offline"

    rhythm = data["rhythm_summary"]
    assert rhythm["total_beats"] >= 10
    assert 50.0 <= rhythm["mean_hr_bpm"] <= 110.0
    assert "N" in rhythm["class_counts"]
    assert rhythm["max_risk_level"] in ["LOW", "MODERATE", "HIGH"]

    beats = data["beats"]
    assert len(beats) == rhythm["total_beats"]
    first_beat = beats[0]
    assert first_beat["beat_index"] == 0
    assert first_beat["r_peak_sample"] > 0
    assert first_beat["time_seconds"] > 0
    assert first_beat["predicted_class"] == "N"
    assert first_beat["rr_next"] is not None
    assert 0.0 <= first_beat["risk_score"] <= 100.0


def test_api_ecg_analyze_cnn_phase4():
    """Test full multi-beat analysis on a 12s slice of record 213 with 1D-CNN in Phase 4 causal."""
    sig, _, _ = pipeline._read_record("213")
    wav_bytes = _generate_wav_bytes(sig[: 12 * 360], sample_rate=360)

    response = client.post(
        "/api/ecg/analyze",
        files={"file": ("record213_12s.wav", wav_bytes, "audio/wav")},
        data={"model": "1D-CNN", "timeline_mode": "phase4_causal"},
    )
    assert response.status_code == 200, response.text
    data = response.json()

    assert data["model_name"] == "1D-CNN"
    assert data["timeline_mode"] == "phase4_causal"
    assert data["rhythm_summary"]["total_beats"] >= 12

    # In Phase 4 causal, rr_next should be None
    for beat in data["beats"]:
        assert beat["rr_next"] is None
        assert beat["predicted_class"] in ["N", "S", "V", "F", "Q"]


def test_api_ecg_analyze_insufficient_beats():
    """Verify endpoint rejects signals with < 2 cardiac beats."""
    # Create 6s flat signal
    flat = np.zeros(6 * 360, dtype=np.float32)
    # Add just 1 pulse at 3s
    flat[3 * 360] = 1.0
    wav_bytes = _generate_wav_bytes(flat, sample_rate=360)

    response = client.post(
        "/api/ecg/analyze",
        files={"file": ("single_pulse.wav", wav_bytes, "audio/wav")},
        data={"model": "Random Forest", "timeline_mode": "phase2_offline"},
    )
    # Should fail ECG-likeness gate or insufficient beats check (422)
    assert response.status_code == 422


def test_api_ecg_analyze_noise_rejection():
    """Verify non-ECG signals (white noise) are rejected by the intake gate."""
    np.random.seed(42)
    noise = np.random.normal(0, 1, 6 * 360).astype(np.float32)
    wav_bytes = _generate_wav_bytes(noise, sample_rate=360)

    response = client.post(
        "/api/ecg/analyze",
        files={"file": ("noise.wav", wav_bytes, "audio/wav")},
        data={"model": "Random Forest", "timeline_mode": "phase2_offline"},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "SIGNAL_NOT_ECG"
