"""
Test suite for Recommendation Engine and Symptom Escalation.

Covers:
- Deterministic triage tiers (ROUTINE, ELECTIVE_CLINICAL_REVIEW, URGENT_EVALUATION, EMERGENCY)
- Ectopic burden thresholds (V >= 10%, S >= 5%)
- Hemodynamic triggers (severe bradycardia < 45 bpm, tachycardia > 130 bpm, pauses)
- Red-flag symptom escalation (chest pain, syncope, dyspnea -> EMERGENCY)
- Non-red-flag symptom escalation (palpitations -> ELECTIVE_CLINICAL_REVIEW)
- Verification that risk score R remains strictly unmodified
- Mandatory academic disclaimer presence
- POST /api/ecg/recommendations endpoint integration
"""

import pytest
from fastapi.testclient import TestClient

from dashboard_web.backend.app.main import app
from dashboard_web.backend.app.recommendation_engine import recommendation_engine

client = TestClient(app)


@pytest.fixture
def base_normal_summary():
    return {
        "total_beats": 15,
        "mean_hr_bpm": 72.0,
        "min_hr_bpm": 68.0,
        "max_hr_bpm": 76.0,
        "class_counts": {"N": 15, "S": 0, "V": 0, "F": 0, "Q": 0},
        "burden_percentages": {"N": 100.0, "S": 0.0, "V": 0.0, "F": 0.0, "Q": 0.0},
        "max_risk_level": "LOW",
        "max_risk_score": 12.5,
        "pause_count": 0,
        "duration_seconds": 12.5,
    }


def test_recommendation_routine_normal(base_normal_summary):
    """Normal rhythm with no symptoms yields ROUTINE triage tier."""
    res = recommendation_engine.evaluate(base_normal_summary, symptoms=[])
    assert res["triage_tier"] == "ROUTINE"
    assert res["urgency_level"] == "low"
    assert res["symptom_escalation_applied"] is False
    assert len(res["symptoms_reported"]) == 0
    assert "Academic research prototype only" in res["disclaimer"]


def test_recommendation_high_risk_beat_escalation(base_normal_summary):
    """High risk cardiac cycles escalate base tier to URGENT_EVALUATION."""
    summary = dict(base_normal_summary)
    summary["max_risk_level"] = "HIGH"
    summary["max_risk_score"] = 78.4

    res = recommendation_engine.evaluate(summary, symptoms=[])
    assert res["triage_tier"] == "URGENT_EVALUATION"
    assert res["urgency_level"] == "high"
    assert any("High-risk" in r for r in res["clinical_rationale"])


def test_recommendation_high_v_burden_escalation(base_normal_summary):
    """Ventricular burden >= 10% escalates triage to URGENT_EVALUATION."""
    summary = dict(base_normal_summary)
    summary["burden_percentages"] = {"N": 85.0, "S": 0.0, "V": 15.0, "F": 0.0, "Q": 0.0}

    res = recommendation_engine.evaluate(summary, symptoms=[])
    assert res["triage_tier"] == "URGENT_EVALUATION"
    assert any("premature ventricular contraction" in r for r in res["clinical_rationale"])


def test_recommendation_pauses_escalation(base_normal_summary):
    """Prolonged cardiac pauses (> 2.0s) escalate triage to URGENT_EVALUATION."""
    summary = dict(base_normal_summary)
    summary["pause_count"] = 2

    res = recommendation_engine.evaluate(summary, symptoms=[])
    assert res["triage_tier"] == "URGENT_EVALUATION"
    assert any("prolonged cardiac pause" in r for r in res["clinical_rationale"])


def test_recommendation_severe_brady_and_tachy(base_normal_summary):
    """Severe bradycardia (< 45 bpm) and tachycardia (> 130 bpm) escalate to URGENT_EVALUATION."""
    # Bradycardia
    brady = dict(base_normal_summary)
    brady["mean_hr_bpm"] = 41.5
    res_brady = recommendation_engine.evaluate(brady, symptoms=[])
    assert res_brady["triage_tier"] == "URGENT_EVALUATION"
    assert any("bradycardia" in r.lower() for r in res_brady["clinical_rationale"])

    # Tachycardia
    tachy = dict(base_normal_summary)
    tachy["mean_hr_bpm"] = 142.0
    res_tachy = recommendation_engine.evaluate(tachy, symptoms=[])
    assert res_tachy["triage_tier"] == "URGENT_EVALUATION"
    assert any("tachycardia" in r.lower() for r in res_tachy["clinical_rationale"])


def test_symptom_escalation_red_flags(base_normal_summary):
    """Red-flag symptoms (chest pain, syncope, dyspnea) immediately escalate to EMERGENCY."""
    # Chest pain
    res_cp = recommendation_engine.evaluate(base_normal_summary, symptoms=["chest_pain"])
    assert res_cp["triage_tier"] == "EMERGENCY"
    assert res_cp["urgency_level"] == "critical"
    assert res_cp["symptom_escalation_applied"] is True
    assert any("RED-FLAG SYMPTOM" in r and "Chest pain" in r for r in res_cp["clinical_rationale"])

    # Syncope
    res_syn = recommendation_engine.evaluate(base_normal_summary, symptoms=["syncope"])
    assert res_syn["triage_tier"] == "EMERGENCY"
    assert res_syn["symptom_escalation_applied"] is True

    # Severe dyspnea
    res_dys = recommendation_engine.evaluate(base_normal_summary, symptoms=["severe_dyspnea"])
    assert res_dys["triage_tier"] == "EMERGENCY"
    assert res_dys["symptom_escalation_applied"] is True


def test_symptom_palpitations_non_red_flag(base_normal_summary):
    """Palpitations without red-flag symptoms escalate to ELECTIVE_CLINICAL_REVIEW."""
    res = recommendation_engine.evaluate(base_normal_summary, symptoms=["palpitations"])
    assert res["triage_tier"] == "ELECTIVE_CLINICAL_REVIEW"
    assert res["urgency_level"] == "moderate"
    assert res["symptom_escalation_applied"] is True


def test_model_score_r_unmodified_by_symptoms(base_normal_summary):
    """Verify that symptoms alter clinical guidance without modifying objective risk score R."""
    orig_r = base_normal_summary["max_risk_score"]
    # Evaluate with severe symptoms
    res = recommendation_engine.evaluate(base_normal_summary, symptoms=["chest_pain", "syncope"])
    # The summary object passed in must retain its exact numeric score
    assert base_normal_summary["max_risk_score"] == orig_r
    assert res["triage_tier"] == "EMERGENCY"


def test_technical_notes_on_low_signal_quality(base_normal_summary):
    """Low signal quality (< 0.70) adds technical disclaimer."""
    res = recommendation_engine.evaluate(base_normal_summary, symptoms=[], signal_quality=0.55)
    assert any("Signal quality metric is degraded" in note for note in res["technical_notes"])


def test_api_recommendations_endpoint(base_normal_summary):
    """Test POST /api/ecg/recommendations endpoint integration."""
    payload = {
        "rhythm_summary": base_normal_summary,
        "symptoms": ["chest_pain"],
        "signal_quality": 0.92,
    }
    response = client.post("/api/ecg/recommendations", json=payload)
    assert response.status_code == 200, response.text
    data = response.json()

    assert data["triage_tier"] == "EMERGENCY"
    assert data["urgency_level"] == "critical"
    assert data["symptom_escalation_applied"] is True
    assert "Chest pain" in data["symptoms_reported"][0]
    assert "Academic research prototype only" in data["disclaimer"]
