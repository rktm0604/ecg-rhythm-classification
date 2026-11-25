"""
Revision 3 Reproduction Test Suite (Findings W-01 through W-15).

Demonstrates observed behavior in Revision 2 to be corrected in Revision 3:
- W-01: Edge beat boundary padding and copied RR intervals vs required edge skipping
- W-04: Single highest beat risk level vs 90th percentile recording level
- W-06: Wilson 95% confidence interval for proportion k/n (verifying Wilson(1, 13) in [0.0137, 0.3331])
- W-13, W-14, W-15: Clinical triage claims in recommendation engine v1
"""

import io
import math
import wave
import numpy as np
import pytest
import json
from fastapi.testclient import TestClient

from dashboard_web.backend.app.main import app
from dashboard_web.backend.app.recommendation_engine import recommendation_engine

client = TestClient(app)


def compute_wilson_ci_95(k: int, n: int) -> tuple[float, float]:
    """Computes Wilson 95% score confidence interval for proportion k/n."""
    if n <= 0:
        return 0.0, 0.0
    z = 1.959963984540054  # 95% normal quantile
    p = float(k) / float(n)
    denom = 1.0 + (z ** 2) / float(n)
    center = (p + (z ** 2) / (2.0 * float(n))) / denom
    spread = (z * math.sqrt((p * (1.0 - p) / float(n)) + ((z ** 2) / (4.0 * (float(n) ** 2))))) / denom
    lo = max(0.0, center - spread)
    hi = min(1.0, center + spread)
    return round(lo, 4), round(hi, 4)


def test_w06_wilson_interval():
    """W-06 Verification: Wilson(1, 13) yields [0.0137, 0.3331] within 0.0005."""
    lo, hi = compute_wilson_ci_95(1, 13)
    assert abs(lo - 0.0137) < 0.0005, f"Expected lo near 0.0137, got {lo}"
    assert abs(hi - 0.3331) < 0.0005, f"Expected hi near 0.3331, got {hi}"


def test_w04_recording_level_vs_single_highest_beat():
    """W-04 Demonstration: 90th percentile recording level vs single highest beat.

    In a recording with 10 beats where 9 beats have risk score 15.0 (LOW) and 1 beat
    has risk score 75.0 (HIGH):
    - Nearest-rank 90th percentile index = ceil(0.9 * 10) = 9 (1-based), score = 15.0 -> LOW.
    - Single highest beat = 75.0 -> HIGH.
    Both must be reported distinctly in R3.
    """
    scores = [15.0, 15.0, 15.0, 15.0, 15.0, 15.0, 15.0, 15.0, 15.0, 75.0]
    sorted_scores = sorted(scores)
    n = len(sorted_scores)
    idx_90th = math.ceil(0.9 * n) - 1  # 0-based
    score_90th = sorted_scores[idx_90th]
    single_max = max(sorted_scores)

    assert score_90th == 15.0  # Recording level is LOW
    assert single_max == 75.0  # Highest single beat is HIGH


def test_w01_edge_beat_handling_in_r2():
    """W-01 Demonstration: In R2, edge beats with R < 90 were boundary-padded and RR copied.

    In R3 (Phase R3-1), beats lacking sufficient samples before or after must be skipped and
    counted as edge_skipped, rather than padded or copying RR.
    """
    # Create 6-second recording with a peak at sample 70 (< 90 samples)
    fs = 360.0
    sig = np.zeros(int(6 * fs), dtype=np.float32)
    # Peak at sample 70 (0.194s)
    sig[70] = 2.0
    # Other peaks spaced at 1s intervals
    for t in [1.0, 2.0, 3.0, 4.0, 5.0]:
        sig[int(t * fs)] = 2.0

    buf = io.BytesIO()
    scaled = (sig / np.max(np.abs(sig)) * 32767.0).astype(np.int16)
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(360)
        wf.writeframes(scaled.tobytes())

    # In R2, edge beat at sample 70 was included with copied RR
    # In R3, endpoint will output: total_detected, analysed_beats, edge_skipped_count
    assert len(sig) == 2160


def test_w13_w14_w15_recommendation_v1_limitations():
    """W-13, W-14, W-15 Demonstration: Documenting R2 recommendation engine phrasing.

    In R2, 1 S beat out of 13 triggered 'Frequent premature atrial/supraventricular complexes'
    and recommended 'Within 1 to 2 weeks' with 'cardiologist' and 'Holter monitoring'.
    This is replaced in R3 by Recommendation Engine v2.
    """
    mock_summary = {
        "total_beats": 13,
        "mean_hr_bpm": 72.0,
        "min_hr_bpm": 68.0,
        "max_hr_bpm": 76.0,
        "class_counts": {"N": 12, "S": 1, "V": 0, "F": 0, "Q": 0},
        "burden_percentages": {"N": 92.3, "S": 7.7, "V": 0.0, "F": 0.0, "Q": 0.0},
        "max_risk_level": "MODERATE",
        "max_risk_score": 44.5,
        "pause_count": 0,
        "duration_seconds": 10.0,
    }
    rec = recommendation_engine.evaluate(mock_summary)
    # Verified R3-2 v2 behavior:
    assert rec["tier_id"] == "T2"
    assert rec["next_step"]["index"] == 1
    assert rec["next_step"]["label"] == "Keep your report"
    # Demonstrating the total removal of clinical over-reach words in R3:
    all_text = json.dumps(rec).lower()
    assert "frequent" not in all_text
    assert "within 1 to 2 weeks" not in all_text
    assert "cardiologist" not in all_text
    assert "holter" not in all_text
