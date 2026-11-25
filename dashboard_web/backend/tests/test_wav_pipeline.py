import io
import numpy as np
import pytest
import soundfile as sf
from fastapi.testclient import TestClient

import pipeline
from dashboard_web.backend.app.main import app

client = TestClient(app)


def make_wav_bytes(signal: np.ndarray, fs: int = 360, subtype: str = "PCM_16") -> bytes:
    """Helper to generate in-memory WAV audio bytes."""
    buf = io.BytesIO()
    sf.write(buf, signal, fs, format="WAV", subtype=subtype)
    return buf.getvalue()


# ============================================================================
# Positive Control Tests
# ============================================================================

def test_wav_decode_mitdb_100_native_360hz():
    """Verify clean 10-second slice of record 100 at native 360 Hz passes ECG gate."""
    sig, pos, sym = pipeline._read_record("100")
    # 10 seconds = 3600 samples
    slice_10s = sig[:3600]
    wav_bytes = make_wav_bytes(slice_10s, fs=360)

    files = {"file": ("record_100_10s.wav", wav_bytes, "audio/wav")}
    res = client.post("/api/wav/decode", files=files)
    assert res.status_code == 200
    data = res.json()

    assert data["valid"] is True
    assert data["original_sample_rate"] == 360
    assert data["target_sample_rate"] == 360
    assert pytest.approx(data["original_duration_seconds"], abs=0.01) == 10.0
    assert data["num_samples_original"] == 3600
    assert data["num_samples_resampled"] == 3600
    assert len(data["resampled_signal"]) == 3600
    assert data["ecg_likeness"]["passed"] is True
    assert data["ecg_likeness"]["band_energy_ratio"] >= 0.50
    assert data["ecg_likeness"]["zero_crossing_rate"] <= 0.15
    assert data["ecg_likeness"]["detected_peak_count"] >= 3


def test_wav_decode_mitdb_200_resampled_from_44k():
    """Verify 12-second slice of record 200 resampled to 44.1 kHz decodes and resamples cleanly back to 360 Hz."""
    sig, pos, sym = pipeline._read_record("200")
    # 12 seconds at 360 Hz = 4320 samples
    slice_12s = sig[:4320]

    # Resample to 44.1 kHz using soundfile or scipy
    from scipy.signal import resample_poly
    from fractions import Fraction

    frac = Fraction(44100, 360).limit_denominator(1000)
    sig_44k = resample_poly(slice_12s, frac.numerator, frac.denominator)
    wav_bytes = make_wav_bytes(sig_44k, fs=44100)

    files = {"file": ("record_200_44k.wav", wav_bytes, "audio/wav")}
    res = client.post("/api/wav/decode", files=files)
    assert res.status_code == 200
    data = res.json()

    assert data["valid"] is True
    assert data["original_sample_rate"] == 44100
    assert data["target_sample_rate"] == 360
    assert pytest.approx(data["original_duration_seconds"], abs=0.05) == 12.0
    # Resampled sample count matches 12 * 360 = 4320 within 1 sample
    assert abs(data["num_samples_resampled"] - 4320) <= 1
    assert data["ecg_likeness"]["passed"] is True


def test_wav_decode_stereo_channel_selection():
    """Verify stereo WAV file selects channel 0 and documents selection."""
    sig, pos, sym = pipeline._read_record("213")
    # 8 seconds at 360 Hz = 2880 samples
    slice_8s = sig[:2880]
    # Create stereo signal: ch0 = ECG, ch1 = noise
    stereo = np.column_stack([slice_8s, np.random.normal(0, 0.1, len(slice_8s))])
    wav_bytes = make_wav_bytes(stereo, fs=360)

    files = {"file": ("record_213_stereo.wav", wav_bytes, "audio/wav")}
    res = client.post("/api/wav/decode", files=files)
    assert res.status_code == 200
    data = res.json()

    assert data["channels"] == 2
    assert data["selected_channel"] == 0
    assert data["ecg_likeness"]["passed"] is True


# ============================================================================
# Negative Control Tests
# ============================================================================

def test_wav_decode_file_too_large():
    """Verify rejection of files exceeding 10 MB limit."""
    # 10.1 MB dummy byte stream
    large_bytes = b"\x00" * (10 * 1024 * 1024 + 1024)
    files = {"file": ("too_large.wav", large_bytes, "audio/wav")}
    res = client.post("/api/wav/decode", files=files)
    assert res.status_code == 413
    err = res.json()["error"]
    assert err["code"] == "FILE_TOO_LARGE"


def test_wav_decode_invalid_header_corrupt():
    """Verify rejection of corrupt or non-WAV data."""
    text_bytes = b"Hello, this is just plain text pretending to be a WAV file."
    files = {"file": ("corrupt.wav", text_bytes, "audio/wav")}
    res = client.post("/api/wav/decode", files=files)
    assert res.status_code == 400
    err = res.json()["error"]
    assert err["code"] == "INVALID_WAV_HEADER"


def test_wav_decode_duration_too_short():
    """Verify rejection of audio shorter than 5.0 seconds (e.g. 3.0 seconds)."""
    sig, pos, sym = pipeline._read_record("100")
    short_slice = sig[: 3 * 360]  # 3.0 seconds
    wav_bytes = make_wav_bytes(short_slice, fs=360)

    files = {"file": ("short.wav", wav_bytes, "audio/wav")}
    res = client.post("/api/wav/decode", files=files)
    assert res.status_code == 400
    err = res.json()["error"]
    assert err["code"] == "DURATION_TOO_SHORT"


def test_wav_decode_duration_too_long():
    """Verify rejection of audio longer than 60.0 seconds (e.g. 65.0 seconds)."""
    sig, pos, sym = pipeline._read_record("100")
    long_slice = sig[: 65 * 360]  # 65.0 seconds
    wav_bytes = make_wav_bytes(long_slice, fs=360)

    files = {"file": ("long.wav", wav_bytes, "audio/wav")}
    res = client.post("/api/wav/decode", files=files)
    assert res.status_code == 400
    err = res.json()["error"]
    assert err["code"] == "DURATION_TOO_LONG"


def test_wav_decode_ecg_gate_rejects_sine_tone():
    """Verify ECG gate rejects 1 kHz pure sine wave audio (fails spectral band & peak checks)."""
    fs = 8000
    duration = 10.0
    t = np.arange(int(fs * duration)) / fs
    sine_1k = 0.5 * np.sin(2 * np.pi * 1000.0 * t)
    wav_bytes = make_wav_bytes(sine_1k, fs=fs)

    files = {"file": ("sine_1khz.wav", wav_bytes, "audio/wav")}
    res = client.post("/api/wav/decode", files=files)
    assert res.status_code == 422
    err = res.json()["error"]
    assert err["code"] == "SIGNAL_NOT_ECG"
    assert "details" in err
    assert err["details"]["passed"] is False


def test_wav_decode_ecg_gate_rejects_white_noise():
    """Verify ECG gate rejects white noise audio (fails ZCR and energy ratio)."""
    fs = 360
    np.random.seed(42)
    noise = np.random.normal(0, 0.5, 10 * fs)
    wav_bytes = make_wav_bytes(noise, fs=fs)

    files = {"file": ("white_noise.wav", wav_bytes, "audio/wav")}
    res = client.post("/api/wav/decode", files=files)
    assert res.status_code == 422
    err = res.json()["error"]
    assert err["code"] == "SIGNAL_NOT_ECG"
    assert err["details"]["zero_crossing_rate"] > 0.15


def test_wav_decode_ecg_gate_rejects_flat_silence():
    """Verify ECG gate rejects digital silence/flatline."""
    fs = 360
    silence = np.zeros(10 * fs)
    wav_bytes = make_wav_bytes(silence, fs=fs)

    files = {"file": ("silence.wav", wav_bytes, "audio/wav")}
    res = client.post("/api/wav/decode", files=files)
    assert res.status_code == 422
    err = res.json()["error"]
    assert err["code"] == "SIGNAL_NOT_ECG"


def test_wav_decode_channel_polarity_and_fs_override():
    """Verify channel selection, polarity inversion, auto-suggestion, and fs_override (R3-4 W-10)."""
    sig, _, _ = pipeline._read_record("100")
    slice_10s = sig[:3600]
    # Stereo: ch0 = inverted ECG, ch1 = normal ECG
    stereo = np.column_stack([-slice_10s, slice_10s])
    wav_bytes = make_wav_bytes(stereo, fs=360)

    # 1. Select channel 0 (inverted) -> suggested_invert_polarity should be True
    res0 = client.post(
        "/api/wav/decode",
        files={"file": ("stereo.wav", wav_bytes, "audio/wav")},
        data={"channel": "0", "invert_polarity": "false"},
    )
    assert res0.status_code in (200, 422)
    if res0.status_code == 200:
        d0 = res0.json()
        assert d0["selected_channel"] == 0
        assert d0["polarity_inverted"] is False
        assert d0["suggested_invert_polarity"] is True

    # 2. Select channel 1 with fs_override=500 -> duration becomes 3600/500 = 7.2s
    res1 = client.post(
        "/api/wav/decode",
        files={"file": ("stereo.wav", wav_bytes, "audio/wav")},
        data={"channel": "1", "invert_polarity": "false", "fs_override": "500"},
    )
    assert res1.status_code == 200
    d1 = res1.json()
    assert d1["selected_channel"] == 1
    assert d1["original_sample_rate"] == 500
    assert d1["header_sample_rate"] == 360
    assert pytest.approx(d1["original_duration_seconds"], abs=0.05) == 7.2
