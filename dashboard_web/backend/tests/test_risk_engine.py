import numpy as np
import pytest

from dashboard_web.backend.app.risk_engine import (
    RiskEngine,
    compute_wilson_ci,
)


@pytest.fixture
def engine():
    return RiskEngine()


def test_wilson_score_confidence_interval():
    # 0 out of 10
    low0, high0 = compute_wilson_ci(0, 10)
    assert low0 == 0.0
    assert 0.0 < high0 < 0.35

    # 5 out of 10 (50%) -> centered at 0.5
    low5, high5 = compute_wilson_ci(5, 10)
    assert 0.20 < low5 < 0.50
    assert 0.50 < high5 < 0.80

    # 10 out of 10
    low10, high10 = compute_wilson_ci(10, 10)
    assert 0.65 < low10 < 1.0
    assert pytest.approx(high10, abs=1e-5) == 1.0



def test_model_severity_weights(engine):
    # Pure N: severity = 0.0
    assert engine.compute_model_severity({"N": 1.0, "S": 0.0, "V": 0.0, "F": 0.0, "Q": 0.0}) == 0.0

    # Pure V: severity = 0.90
    assert pytest.approx(
        engine.compute_model_severity({"N": 0.0, "S": 0.0, "V": 1.0, "F": 0.0, "Q": 0.0}), abs=1e-5
    ) == 0.90

    # Pure S: severity = 0.50
    assert pytest.approx(
        engine.compute_model_severity({"N": 0.0, "S": 1.0, "V": 0.0, "F": 0.0, "Q": 0.0}), abs=1e-5
    ) == 0.50

    # Pure F: severity = 0.70
    assert pytest.approx(
        engine.compute_model_severity({"N": 0.0, "S": 0.0, "V": 0.0, "F": 1.0, "Q": 0.0}), abs=1e-5
    ) == 0.70

    # Pure Q: severity = 0.50
    assert pytest.approx(
        engine.compute_model_severity({"N": 0.0, "S": 0.0, "V": 0.0, "F": 0.0, "Q": 1.0}), abs=1e-5
    ) == 0.50


def test_rhythm_irregularity(engine):
    # Completely regular rhythm -> I = 0.0
    i_reg = engine.compute_rhythm_irregularity(rr_prev=300.0, rr_next=300.0, rr_local=300.0)
    assert pytest.approx(i_reg, abs=1e-5) == 0.0

    # Ectopic beat at 1.5x local average -> I = 1.0
    i_15 = engine.compute_rhythm_irregularity(rr_prev=450.0, rr_next=300.0, rr_local=300.0)
    assert pytest.approx(i_15, abs=1e-5) == 1.0

    # Phase 4 causal (no rr_next): past ratio only
    i_p4 = engine.compute_rhythm_irregularity(
        rr_prev=450.0, rr_next=None, rr_local=300.0, experiment="phase4_causal"
    )
    assert pytest.approx(i_p4, abs=1e-5) == 1.0


def test_morphology_deviation_reference(engine):
    # Exactly matching normal reference medians -> M = 0.0
    ref = engine.ref_stats["normal_morphology_reference"]
    res_exact = engine.compute_morphology_deviation(
        qrs_width_ms=ref["qrs_width_ms"]["median"],
        r_amplitude=ref["r_amplitude"]["median"],
        area_asymmetry=ref["area_asymmetry"]["median"],
    )
    assert pytest.approx(res_exact["morphology_score"], abs=1e-5) == 0.0

    # Highly deviant morphology (wide QRS, massive amplitude, severe asymmetry)
    res_dev = engine.compute_morphology_deviation(
        qrs_width_ms=250.0,
        r_amplitude=6.0,
        area_asymmetry=0.8,
    )
    assert res_dev["morphology_score"] > 0.5


def test_threshold_boundaries_and_categorization(engine):
    # 1. LOW: Perfect normal beat
    res_low = engine.compute_risk(
        probabilities={"N": 1.0, "S": 0.0, "V": 0.0, "F": 0.0, "Q": 0.0},
        rr_prev=300.0,
        rr_next=300.0,
        rr_local=300.0,
        qrs_width_ms=77.78,
        r_amplitude=1.25,
        area_asymmetry=0.05,
        signal_quality=1.0,
        normalized_entropy=0.0,
    )
    assert res_low["risk_score"] < 25.0
    assert res_low["risk_level"] == "LOW"
    assert res_low["confidence_level"] == "High"

    # 2. MODERATE: Mildly abnormal (e.g. S beat)
    res_mod = engine.compute_risk(
        probabilities={"N": 0.1, "S": 0.9, "V": 0.0, "F": 0.0, "Q": 0.0},
        rr_prev=250.0,
        rr_next=350.0,
        rr_local=300.0,
        qrs_width_ms=80.0,
        r_amplitude=1.3,
        area_asymmetry=0.1,
        signal_quality=0.9,
        normalized_entropy=0.2,
    )
    assert 25.0 <= res_mod["risk_score"] < 60.0
    assert res_mod["risk_level"] == "MODERATE"

    # 3. HIGH: Severe ventricular ectopic (V beat)
    res_high = engine.compute_risk(
        probabilities={"N": 0.0, "S": 0.0, "V": 1.0, "F": 0.0, "Q": 0.0},
        rr_prev=180.0,
        rr_next=420.0,
        rr_local=300.0,
        qrs_width_ms=180.0,
        r_amplitude=3.5,
        area_asymmetry=0.6,
        signal_quality=0.95,
        normalized_entropy=0.0,
    )
    assert res_high["risk_score"] >= 60.0
    assert res_high["risk_level"] == "HIGH"


def test_inconclusive_quality_guardrail(engine):
    # Even if score would be HIGH, if Q < 0.5 -> INCONCLUSIVE
    res_inconclusive = engine.compute_risk(
        probabilities={"N": 0.0, "S": 0.0, "V": 1.0, "F": 0.0, "Q": 0.0},
        rr_prev=180.0,
        rr_next=420.0,
        rr_local=300.0,
        qrs_width_ms=180.0,
        r_amplitude=3.5,
        area_asymmetry=0.6,
        signal_quality=0.30,  # Below 0.5 threshold
        normalized_entropy=0.1,
    )
    assert res_inconclusive["risk_level"] == "INCONCLUSIVE"
    assert "Inconclusive Quality" in res_inconclusive["level_text"]
    assert "below acceptable threshold" in res_inconclusive["interpretation_note"]


def test_monotonicity_wrt_ventricular_probability(engine):
    # Shifting probability from N to V must monotonically increase risk score R
    scores = []
    for p_v in np.linspace(0.0, 1.0, 11):
        p_n = 1.0 - p_v
        r = engine.compute_risk(
            probabilities={"N": p_n, "S": 0.0, "V": p_v, "F": 0.0, "Q": 0.0},
            rr_prev=300.0,
            rr_next=300.0,
            rr_local=300.0,
            qrs_width_ms=77.78,
            r_amplitude=1.25,
            area_asymmetry=0.05,
            signal_quality=1.0,
            normalized_entropy=0.1,
        )
        scores.append(r["risk_score"])

    # Strictly non-decreasing
    for idx in range(len(scores) - 1):
        assert scores[idx + 1] >= scores[idx]


def test_sequence_summary_burden_and_hrv(engine):
    # Sequence of 10 beats: 8 N, 2 V
    beats = []
    for i in range(8):
        beats.append({
            "predicted_class": "N",
            "risk": {"risk_score": 10.0},
            "rr_prev": 360.0,  # 1000 ms
        })
    for i in range(2):
        beats.append({
            "predicted_class": "V",
            "risk": {"risk_score": 85.0},
            "rr_prev": 240.0,  # 666.67 ms
        })

    summary = engine.compute_sequence_summary(beats)
    assert summary["total_beats"] == 10
    assert summary["ectopic_count"] == 2
    assert pytest.approx(summary["ectopic_burden"], abs=1e-4) == 0.20
    assert "N" in summary["class_proportions_with_wilson_95"]
    assert "V" in summary["class_proportions_with_wilson_95"]

    # HRV metrics
    hrv = summary["hrv_metrics"]
    assert hrv["sdnn_ms"] > 0.0
    assert hrv["rmssd_ms"] > 0.0

    # 90th percentile of scores (10, 10, 10, 10, 10, 10, 10, 10, 85, 85)
    # 90th percentile is ~85 -> sequence level HIGH
    assert summary["p90_risk_score"] >= 60.0
    assert summary["sequence_risk_level"] == "HIGH"
