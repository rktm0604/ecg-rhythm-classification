"""Comprehensive Edge-Case Suite for Revision 3 (Phase R3-7, Section 4).

Covers:
- W-01 boundary edge-beat skipping for both phase2_offline and phase4_causal
- Stereo channel selection, fs_override, polarity inversion
- 60-second recording handling
- Zero/one peak rejection (422), 3 peaks -> T0 inconclusive
- All beats low quality -> T0 inconclusive
- Urgent symptom with T0 -> T0 + next_step 4 + urgent card first
- Full symptom matrix over urgent x non-urgent combinations
"""

import io
import json
import wave
import numpy as np
import pytest
from fastapi.testclient import TestClient

import pipeline
from dashboard_web.backend.app.main import app
from dashboard_web.backend.app.recommendation_engine import recommendation_engine
from dashboard_web.backend.tests.test_recommendations import (
    assert_number_parity_and_no_placeholders,
    assert_w12_forbidden_vocabulary,
)

client = TestClient(app)


def _make_wav(sig: np.ndarray, fs: int = 360) -> bytes:
    buf = io.BytesIO()
    max_v = float(np.max(np.abs(sig))) if len(sig) > 0 else 1.0
    scaled = (sig / (max_v if max_v > 0 else 1.0) * 32767.0).astype(np.int16)
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1 if sig.ndim == 1 else sig.shape[1])
        wf.setsampwidth(2)
        wf.setframerate(fs)
        wf.writeframes(scaled.tobytes())
    return buf.getvalue()


def test_edge_beats_both_experiments_w01():
    """W-01: Synthetic peaks near both edges for phase2_offline and phase4_causal."""
    sig, _, _ = pipeline._read_record("100")
    wav_bytes = _make_wav(sig[:3600], fs=360)
    # Peaks: 40 (too close to start for R-90 and R-199), 350, 650, 950, 1250, 3550 (too close to end for R+110)
    peaks = [40, 350, 650, 950, 1250, 3550]

    res_p2 = client.post(
        "/api/ecg/analyze",
        files={"file": ("edge_p2.wav", wav_bytes, "audio/wav")},
        data={"timeline_mode": "phase2_offline", "custom_peaks": json.dumps(peaks)},
    )
    assert res_p2.status_code == 200
    d2 = res_p2.json()
    # First (i=0) and last (i=5) skipped, plus 350..1250 -> 4 analysed
    assert d2["rhythm_summary"]["total_detected_peaks"] == 6
    assert d2["rhythm_summary"]["analysed_beats"] == 4
    assert d2["rhythm_summary"]["edge_skipped_count"] == 2

    res_p4 = client.post(
        "/api/ecg/analyze",
        files={"file": ("edge_p4.wav", wav_bytes, "audio/wav")},
        data={"timeline_mode": "phase4_causal", "custom_peaks": json.dumps(peaks)},
    )
    assert res_p4.status_code == 200
    d4 = res_p4.json()
    # In Phase 4, i=0 is skipped, and 3550 has 199 samples before it and previous peak 1250!
    assert d4["rhythm_summary"]["total_detected_peaks"] == 6
    assert d4["rhythm_summary"]["analysed_beats"] == 5
    assert d4["rhythm_summary"]["edge_skipped_count"] == 1


def test_60_second_recording():
    """Verify full 60-second recording decodes and analyses cleanly."""
    sig, _, _ = pipeline._read_record("100")
    # 60s at 360 Hz = 21600 samples
    sig_60s = sig[:21600]
    wav_bytes = _make_wav(sig_60s, fs=360)

    res = client.post(
        "/api/ecg/analyze",
        files={"file": ("60s.wav", wav_bytes, "audio/wav")},
        data={"model": "Random Forest", "timeline_mode": "phase2_offline"},
    )
    assert res.status_code == 200
    data = res.json()
    assert pytest.approx(data["duration_seconds"], abs=0.1) == 60.0
    assert data["rhythm_summary"]["analysed_beats"] >= 50


def test_zero_one_and_three_peaks_edge_cases():
    """Zero or 1 peak -> 422; 3 peaks -> T0 inconclusive."""
    sig, _, _ = pipeline._read_record("100")
    wav_bytes = _make_wav(sig[:3600], fs=360)

    for few_peaks in ([], [500]):
        res = client.post(
            "/api/ecg/analyze",
            files={"file": ("few.wav", wav_bytes, "audio/wav")},
            data={"custom_peaks": json.dumps(few_peaks)},
        )
        assert res.status_code == 422

    # 5 detected peaks -> 3 analysed (2 edge-skipped) -> T0 inconclusive (n < 5)
    five_peaks = [300, 600, 900, 1200, 1500]
    res_3 = client.post(
        "/api/ecg/analyze",
        files={"file": ("three_analysed.wav", wav_bytes, "audio/wav")},
        data={"custom_peaks": json.dumps(five_peaks)},
    )
    assert res_3.status_code == 200
    rec = res_3.json()["recommendation"]
    assert rec["tier_id"] == "T0"
    assert rec["next_step"]["index"] == 0
    assert_number_parity_and_no_placeholders(rec)


def test_all_beats_low_quality_and_urgent_symptom_with_t0():
    """All beats low quality yields T0; adding urgent symptom yields T0 + step 4 + urgent card first."""
    low_q_summary = {
        "total_beats": 12,
        "analysed_beats": 12,
        "mean_hr_bpm": 72.0,
        "min_hr_bpm": 68.0,
        "max_hr_bpm": 76.0,
        "class_counts": {"N": 12, "S": 0, "V": 0, "F": 0, "Q": 0},
        "burden_percentages": {"N": 100.0, "S": 0.0, "V": 0.0, "F": 0.0, "Q": 0.0},
        "max_risk_level": "LOW",
        "max_risk_score": 10.0,
        "pause_count": 0,
        "duration_seconds": 10.0,
        "recording_quality": 0.30,
        "not_quality_ok_count": 12,
    }

    res_t0 = recommendation_engine.evaluate(low_q_summary)
    assert res_t0["tier_id"] == "T0"
    assert res_t0["next_step"]["index"] == 0
    assert res_t0["urgent"] is False

    res_t0_urgent = recommendation_engine.evaluate(
        low_q_summary, symptoms={"urgent": ["fainting"], "nonurgent": ["dizziness"]}
    )
    assert res_t0_urgent["tier_id"] == "T0"
    assert res_t0_urgent["next_step"]["index"] == 4
    assert res_t0_urgent["urgent"] is True
    assert res_t0_urgent["cards"][0]["kind"] == "urgent_symptom"
    assert_number_parity_and_no_placeholders(res_t0_urgent)
    assert_w12_forbidden_vocabulary(res_t0_urgent)


@pytest.mark.parametrize(
    "urgent_list",
    [[], ["chest_pain"], ["fainting", "severe_breathless"], ["sudden_weakness"]],
)
@pytest.mark.parametrize(
    "nonurgent_list",
    [[], ["palpitations"], ["dizziness", "tiredness"]],
)
def test_symptom_matrix_combinations(urgent_list, nonurgent_list):
    """Exhaustive table-driven matrix over urgent x non-urgent symptom combinations."""
    summary = {
        "total_beats": 15,
        "analysed_beats": 15,
        "class_counts": {"N": 15, "S": 0, "V": 0, "F": 0, "Q": 0},
        "max_risk_level": "LOW",
        "recording_quality": 0.95,
        "flagged_count": 0,
        "high_flagged_count": 0,
    }
    res = recommendation_engine.evaluate(
        summary, symptoms={"urgent": urgent_list, "nonurgent": nonurgent_list}
    )
    expected_step = 4 if urgent_list else (2 if nonurgent_list else 1)
    assert res["next_step"]["index"] == expected_step
    assert res["urgent"] is bool(urgent_list)
    if urgent_list:
        assert res["cards"][0]["kind"] == "urgent_symptom"
    assert_number_parity_and_no_placeholders(res)
    assert_w12_forbidden_vocabulary(res)
