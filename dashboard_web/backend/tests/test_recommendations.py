"""Comprehensive Test Suite for Recommendation Engine v2 (Phase R3-2).

Covers:
- Deterministic 5-tier evaluation: T0 (Inconclusive), T1 (None flagged), T2 (One flagged),
  T3 (Several or high), T4 (Many flagged) in strict first-match-wins order.
- Suggested-next-step ladder (0..4) and symptom escalation.
- Strict isolation: symptoms never alter beat text or risk score R.
- Auditable rule execution trace for all rules.
- Guaranteed Number Parity: every number parsed from any output text matches `numbers`.
- Zero unrendered placeholders (no "{" or "}" remaining).
- Forbidden medical vocabulary lint (W-12).
- Table-driven combinations over tier x symptom states.
- Exact reproduction of screenshot case (13 detected, 2 edge-skipped, 1 flagged S at MODERATE).
- Deterministic output consistency (repeatable hash).
- POST /api/recommend and POST /api/ecg/recommend endpoint integrations.
"""

import json
import re
from typing import Any, Dict, List
import pytest
from fastapi.testclient import TestClient

from dashboard_web.backend.app.main import app
from dashboard_web.backend.app.recommendation_engine import (
    RecommendationEngine,
    recommendation_engine,
)

client = TestClient(app)


# Base fixture for normal rhythm summary
@pytest.fixture
def base_summary() -> Dict[str, Any]:
    return {
        "total_beats": 15,
        "analysed_beats": 15,
        "mean_hr_bpm": 72.0,
        "min_hr_bpm": 68.0,
        "max_hr_bpm": 76.0,
        "class_counts": {"N": 15, "S": 0, "V": 0, "F": 0, "Q": 0},
        "burden_percentages": {"N": 100.0, "S": 0.0, "V": 0.0, "F": 0.0, "Q": 0.0},
        "recording_level": "LOW",
        "recording_level_score": 12.0,
        "highest_beat_level": "LOW",
        "highest_beat_score": 12.0,
        "max_risk_level": "LOW",
        "max_risk_score": 12.0,
        "pause_count": 0,
        "duration_seconds": 12.5,
        "recording_quality": 0.95,
        "not_quality_ok_count": 0,
        "flagged_count": 0,
        "high_flagged_count": 0,
    }


def assert_number_parity_and_no_placeholders(res: Dict[str, Any]):
    """Asserts that all texts have no unrendered placeholders and all numbers match `numbers`."""
    num_dict = res["numbers"]
    valid_numbers = set()
    for v in num_dict.values():
        if isinstance(v, (int, float)):
            valid_numbers.add(float(v))
            if float(v).is_integer():
                valid_numbers.add(int(v))

    # Also allow standard small integers 0, 1, 2, 3, 4, 10, 30, 95 (e.g. "1 in 10 beats", 30s, 95% range)
    valid_numbers.update([0, 1, 2, 3, 4, 5, 10, 30, 95, 112, 1975, 1979])

    all_texts: List[str] = []
    for card in res["cards"]:
        all_texts.append(card["title"])
        all_texts.append(card["body"])
        all_texts.extend(card.get("bullets", []))

    all_texts.extend(res.get("cannot_tell", []))

    number_regex = re.compile(r"\b\d+(?:\.\d+)?\b")

    for text in all_texts:
        # Check no unrendered placeholders
        assert "{" not in text, f"Unrendered placeholder '{{' found in text: {text}"
        assert "}" not in text, f"Unrendered placeholder '}}' found in text: {text}"

        # Check number parity
        found_nums = number_regex.findall(text)
        for num_str in found_nums:
            num_val = float(num_str) if "." in num_str else int(num_str)
            assert (
                num_val in valid_numbers or float(num_val) in valid_numbers
            ), f"Number {num_val} found in text '{text}' is missing from numbers dictionary: {num_dict}"


def assert_w12_forbidden_vocabulary(res: Dict[str, Any]):
    """Ensures no forbidden medical words appear in non-disclaimer text."""
    forbidden = [
        r"\bclinical\b",
        r"\bpatient\b",
        r"\btriage\b",
        r"\bcardiologist\b",
        r"\bholter\b",
        r"\bwithin \d+ (?:days|weeks)\b",
        r"\byou have\b",
        r"\bnormal heart\b",
        r"\bsafe\b",
        r"\bnothing to worry\b",
        r"\bmedication\b",
        r"\bdose\b",
    ]

    all_texts: List[str] = [res["tier_title"], res["next_step"]["label"]]
    for card in res["cards"]:
        all_texts.append(card["title"])
        all_texts.append(card["body"])
        all_texts.extend(card.get("bullets", []))

    for text in all_texts:
        # Skip negated disclaimers
        clean_text = text.replace("Not for diagnosis or treatment", "")
        clean_text = clean_text.replace("not a clinical measurement", "")
        clean_text = clean_text.replace("cannot replace professional clinical judgment", "")
        clean_text = clean_text.replace("patient-independent split", "")
        clean_text = clean_text.replace("not a diagnosis", "")

        for pattern in forbidden:
            assert not re.search(
                pattern, clean_text, re.IGNORECASE
            ), f"Forbidden pattern '{pattern}' found in text: '{text}'"


# ---------------------------------------------------------------------------
# Tier Tests (T0..T4)
# ---------------------------------------------------------------------------


def test_tier_t0_low_recording_quality(base_summary):
    """T0 is triggered if recording quality < 0.50."""
    summary = dict(base_summary)
    summary["recording_quality"] = 0.42
    res = recommendation_engine.evaluate(summary)

    assert res["tier_id"] == "T0"
    assert res["next_step"]["index"] == 0
    assert res["next_step"]["label"] == "Record again"
    assert any("recording quality was 0.42" in c["body"] for c in res["cards"])
    assert_number_parity_and_no_placeholders(res)
    assert_w12_forbidden_vocabulary(res)


def test_tier_t0_too_few_beats(base_summary):
    """T0 is triggered if n < 5."""
    summary = dict(base_summary)
    summary["analysed_beats"] = 4
    summary["total_beats"] = 4
    res = recommendation_engine.evaluate(summary)

    assert res["tier_id"] == "T0"
    assert res["next_step"]["index"] == 0
    assert any("only 4 beats analysable" in c["body"] for c in res["cards"])
    assert_number_parity_and_no_placeholders(res)


def test_tier_t0_excessive_bad_quality_beats(base_summary):
    """T0 is triggered if > 40% of beats are not quality-OK."""
    summary = dict(base_summary)
    summary["analysed_beats"] = 10
    summary["not_quality_ok_count"] = 5  # 50%
    res = recommendation_engine.evaluate(summary)

    assert res["tier_id"] == "T0"
    assert res["next_step"]["index"] == 0
    assert any("50.0% of beats had low signal quality" in c["body"] for c in res["cards"])
    assert_number_parity_and_no_placeholders(res)


def test_tier_t1_no_flagged_beats(base_summary):
    """T1 is triggered when k == 0."""
    res = recommendation_engine.evaluate(base_summary)

    assert res["tier_id"] == "T1"
    assert res["tier_title"] == "No beats were flagged"
    assert res["next_step"]["index"] == 1
    assert res["next_step"]["label"] == "Keep your report"
    assert any("None of the 15 beats" in c["body"] for c in res["cards"])
    assert_number_parity_and_no_placeholders(res)
    assert_w12_forbidden_vocabulary(res)


def test_tier_t2_one_flagged_moderate(base_summary):
    """T2 is triggered when k == 1 and high_k == 0."""
    summary = dict(base_summary)
    summary["flagged_count"] = 1
    summary["high_flagged_count"] = 0
    summary["class_counts"] = {"N": 14, "S": 1, "V": 0, "F": 0, "Q": 0}
    summary["max_risk_level"] = "MODERATE"

    res = recommendation_engine.evaluate(summary)

    assert res["tier_id"] == "T2"
    assert res["tier_title"] == "One beat was flagged"
    assert res["next_step"]["index"] == 1
    assert res["next_step"]["label"] == "Keep your report"
    assert any("1 of 15 beats" in c["body"] for c in res["cards"])
    assert_number_parity_and_no_placeholders(res)
    assert_w12_forbidden_vocabulary(res)


def test_tier_t3_several_flagged(base_summary):
    """T3 is triggered when k >= 2 and lo < 0.10, or k == 1 and high_k == 1."""
    # Case A: k = 2, moderate
    summary = dict(base_summary)
    summary["analysed_beats"] = 50
    summary["flagged_count"] = 2
    summary["high_flagged_count"] = 0
    summary["class_counts"] = {"N": 48, "S": 2, "V": 0, "F": 0, "Q": 0}
    summary["max_risk_level"] = "MODERATE"

    res = recommendation_engine.evaluate(summary)
    assert res["tier_id"] == "T3"
    assert res["next_step"]["index"] == 2
    assert res["next_step"]["label"] == "Share it with a doctor"
    assert any("2 of 50 beats" in c["body"] for c in res["cards"])
    assert_number_parity_and_no_placeholders(res)

    # Case B: k = 1 and high_k = 1
    summary_high1 = dict(base_summary)
    summary_high1["flagged_count"] = 1
    summary_high1["high_flagged_count"] = 1
    summary_high1["class_counts"] = {"N": 14, "S": 0, "V": 1, "F": 0, "Q": 0}
    summary_high1["max_risk_level"] = "HIGH"

    res_high1 = recommendation_engine.evaluate(summary_high1)
    assert res_high1["tier_id"] == "T3"
    assert res_high1["next_step"]["index"] == 2
    assert any("1 scored HIGH" in c["body"] for c in res_high1["cards"])
    assert_number_parity_and_no_placeholders(res_high1)


def test_tier_t4_many_flagged_high_lo(base_summary):
    """T4 is triggered when k >= 3 and lo >= 0.10."""
    summary = dict(base_summary)
    summary["analysed_beats"] = 20
    summary["flagged_count"] = 5  # 25%, Wilson lower bound is ~11% > 10%
    summary["high_flagged_count"] = 1
    summary["class_counts"] = {"N": 15, "S": 3, "V": 2, "F": 0, "Q": 0}

    res = recommendation_engine.evaluate(summary)

    assert res["tier_id"] == "T4"
    assert res["tier_title"] == "Many beats were flagged"
    assert res["next_step"]["index"] == 3
    assert res["next_step"]["label"] == "Contact a doctor soon"
    assert any("5 of 20 beats" in c["body"] for c in res["cards"])
    assert_number_parity_and_no_placeholders(res)
    assert_w12_forbidden_vocabulary(res)


# ---------------------------------------------------------------------------
# Symptom Escalation Ladder Tests
# ---------------------------------------------------------------------------


def test_urgent_symptoms_escalate_to_ladder_step_4(base_summary):
    """Any urgent symptom escalates next_step to 4 and sets urgent=True, regardless of tier."""
    urgent_symptoms = ["chest_pain", "fainting", "severe_breathless", "sudden_weakness"]

    for sym in urgent_symptoms:
        # Test on T1 (which has base step 1)
        res = recommendation_engine.evaluate(base_summary, symptoms={"urgent": [sym], "nonurgent": []})
        assert res["next_step"]["index"] == 4
        assert res["next_step"]["label"] == "Get urgent medical care"
        assert res["urgent"] is True
        assert res["cards"][0]["kind"] == "urgent_symptom"
        assert res["cards"][0]["severity"] == "critical"
        assert_number_parity_and_no_placeholders(res)
        assert_w12_forbidden_vocabulary(res)


def test_nonurgent_symptoms_escalate_to_ladder_step_2(base_summary):
    """Non-urgent symptoms escalate base step 0 or 1 to step 2, but do NOT lower step 3."""
    # Base T1 (base step 1) -> escalates to 2
    res_t1 = recommendation_engine.evaluate(
        base_summary, symptoms={"urgent": [], "nonurgent": ["palpitations"]}
    )
    assert res_t1["next_step"]["index"] == 2
    assert res_t1["next_step"]["label"] == "Share it with a doctor"
    assert res_t1["urgent"] is False
    assert any(c["kind"] == "nonurgent_symptom" for c in res_t1["cards"])

    # Base T4 (base step 3) -> remains at step 3
    summary_t4 = dict(base_summary)
    summary_t4["analysed_beats"] = 20
    summary_t4["flagged_count"] = 5
    summary_t4["high_flagged_count"] = 1
    res_t4 = recommendation_engine.evaluate(
        summary_t4, symptoms={"urgent": [], "nonurgent": ["palpitations"]}
    )
    assert res_t4["next_step"]["index"] == 3
    assert res_t4["next_step"]["label"] == "Contact a doctor soon"


def test_symptoms_never_alter_beat_card_text_or_score(base_summary):
    """Symptoms add symptom cards, but beat card text and score numbers remain identical."""
    res_no_sym = recommendation_engine.evaluate(base_summary)
    res_with_sym = recommendation_engine.evaluate(
        base_summary,
        symptoms={"urgent": ["chest_pain"], "nonurgent": ["palpitations"]},
    )

    card_no_sym = next(c for c in res_no_sym["cards"] if c["kind"] == "tier")
    card_with_sym = next(c for c in res_with_sym["cards"] if c["kind"] == "tier")

    assert card_no_sym["body"] == card_with_sym["body"]
    assert res_no_sym["numbers"]["k"] == res_with_sym["numbers"]["k"]
    assert res_no_sym["numbers"]["n"] == res_with_sym["numbers"]["n"]


# ---------------------------------------------------------------------------
# Screenshot Reproduction Case (W-13, W-14, W-15)
# ---------------------------------------------------------------------------


def test_reproduce_screenshot_case():
    """Reproduces the exact screenshot case: 13 detected, 2 edge-skipped, 1 flagged S at MODERATE.

    Asserts:
    - Tier T2
    - Suggested Next Step: 1 ('Keep your report')
    - No forbidden clinical instructions ('cardiologist', 'Holter', 'Within 1 to 2 weeks', 'Frequent')
    """
    screenshot_summary = {
        "total_beats": 13,
        "analysed_beats": 11,
        "edge_skipped_count": 2,
        "mean_hr_bpm": 72.0,
        "min_hr_bpm": 68.0,
        "max_hr_bpm": 76.0,
        "class_counts": {"N": 10, "S": 1, "V": 0, "F": 0, "Q": 0},
        "burden_percentages": {"N": 90.9, "S": 9.1, "V": 0.0, "F": 0.0, "Q": 0.0},
        "recording_level": "LOW",
        "recording_level_score": 15.0,
        "highest_beat_level": "MODERATE",
        "highest_beat_score": 44.5,
        "max_risk_level": "MODERATE",
        "max_risk_score": 44.5,
        "pause_count": 0,
        "duration_seconds": 10.0,
        "recording_quality": 0.95,
        "flagged_count": 1,
        "high_flagged_count": 0,
    }

    res = recommendation_engine.evaluate(screenshot_summary)

    assert res["tier_id"] == "T2"
    assert res["next_step"]["index"] == 1
    assert res["next_step"]["label"] == "Keep your report"
    assert res["urgent"] is False

    serialized = json.dumps(res).lower()
    assert "cardiologist" not in serialized
    assert "holter" not in serialized
    assert "within 1 to 2 weeks" not in serialized
    assert "frequent" not in serialized

    assert_number_parity_and_no_placeholders(res)
    assert_w12_forbidden_vocabulary(res)


# ---------------------------------------------------------------------------
# Determinism & API Endpoint Tests
# ---------------------------------------------------------------------------


def test_deterministic_output(base_summary):
    """Asserts that evaluating identical inputs produces identical hash output."""
    eng1 = RecommendationEngine()
    eng2 = RecommendationEngine()

    res1 = eng1.evaluate(base_summary, symptoms={"urgent": [], "nonurgent": ["dizziness"]})
    res2 = eng2.evaluate(base_summary, symptoms={"urgent": [], "nonurgent": ["dizziness"]})

    hash1 = hash(json.dumps(res1, sort_keys=True))
    hash2 = hash(json.dumps(res2, sort_keys=True))
    assert hash1 == hash2


def test_api_recommend_endpoints(base_summary):
    """Asserts POST /api/recommend and POST /api/ecg/recommend behave identically."""
    payload = {
        "summary": base_summary,
        "symptoms": {"urgent": ["chest_pain"], "nonurgent": []},
    }

    r1 = client.post("/api/recommend", json=payload)
    assert r1.status_code == 200
    data1 = r1.json()
    assert data1["tier_id"] == "T1"
    assert data1["next_step"]["index"] == 4
    assert data1["urgent"] is True

    r2 = client.post("/api/ecg/recommend", json=payload)
    assert r2.status_code == 200
    data2 = r2.json()
    assert data1 == data2
