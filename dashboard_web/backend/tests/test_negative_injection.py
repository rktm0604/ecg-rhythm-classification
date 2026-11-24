import numpy as np
import pytest
from fastapi.testclient import TestClient

from dashboard_web.backend.app.main import app

client = TestClient(app)


def test_malformed_waveform_sample_count():
    """Waveform with fewer or more than 200 samples must fail validation."""
    # 199 samples
    res_199 = client.post(
        "/api/analyze",
        json={
            "model": "Random Forest",
            "experiment": "phase2_offline",
            "waveform": [0.1] * 199,
            "rr_prev": 280.0,
            "rr_next": 280.0,
            "rr_local": 280.0,
        },
    )
    assert res_199.status_code == 422

    # 201 samples
    res_201 = client.post(
        "/api/analyze",
        json={
            "model": "Random Forest",
            "experiment": "phase2_offline",
            "waveform": [0.1] * 201,
            "rr_prev": 280.0,
            "rr_next": 280.0,
            "rr_local": 280.0,
        },
    )
    assert res_201.status_code == 422


def test_empty_waveform_and_sequence():
    """Posting empty waveform and empty sequence must raise a clear client error."""
    res = client.post(
        "/api/analyze",
        json={
            "model": "Random Forest",
            "experiment": "phase2_offline",
            "waveform": [],
            "sequence": [],
        },
    )
    assert res.status_code in (400, 422)


def test_sequence_length_limit():
    """Sequences exceeding 50 beats must be rejected with 422 or 400 validation error."""
    oversized_seq = [
        {
            "waveform": [0.1] * 200,
            "rr_prev": 280.0,
            "rr_next": 280.0,
            "rr_local": 280.0,
        }
        for _ in range(51)
    ]
    res = client.post(
        "/api/analyze",
        json={
            "model": "Random Forest",
            "experiment": "phase2_offline",
            "sequence": oversized_seq,
        },
    )
    assert res.status_code in (400, 422)


def test_flatline_inconclusive_guardrail():
    """Flatline waveform must trigger Q < 0.50 and force INCONCLUSIVE risk level."""
    res = client.post(
        "/api/analyze",
        json={
            "model": "Random Forest",
            "experiment": "phase2_offline",
            "waveform": [0.0] * 200,
            "rr_prev": 280.0,
            "rr_next": 280.0,
            "rr_local": 280.0,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["waveform_analysis"]["quality"]["is_inconclusive"] is True
    assert data["waveform_analysis"]["quality"]["quality_score"] < 0.50
    assert data["risk"]["risk_level"] == "INCONCLUSIVE"


def test_zero_match_filter_prediction_drill():
    """Q + record 100 must return exactly 0 rows with valid response structure."""
    res = client.get("/api/phase2/predictions?true_class=Q&record=100")
    assert res.status_code == 200
    data = res.json()
    assert data["total_matching"] == 0
    assert len(data["rows"]) == 0
    assert len(data["available_records"]) == 20
    assert len(data["available_classes"]) == 5


def test_multi_session_inference_determinism():
    """Repeated calls with identical waveform must return bit-for-bit identical probabilities."""
    rng = np.random.default_rng(42)
    sample_wave = rng.standard_normal(200).tolist()
    payload = {
        "model": "1D-CNN",
        "experiment": "phase2_offline",
        "waveform": sample_wave,
        "rr_prev": 285.0,
        "rr_next": 290.0,
        "rr_local": 288.0,
    }

    res1 = client.post("/api/analyze", json=payload).json()
    res2 = client.post("/api/analyze", json=payload).json()
    res3 = client.post("/api/analyze", json=payload).json()

    assert res1["probabilities"] == res2["probabilities"] == res3["probabilities"]
    assert res1["risk"]["risk_score"] == res2["risk"]["risk_score"] == res3["risk"]["risk_score"]
    assert res1["normalized_entropy"] == res2["normalized_entropy"] == res3["normalized_entropy"]
