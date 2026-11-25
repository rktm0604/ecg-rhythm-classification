from fastapi.testclient import TestClient
from dashboard_web.backend.app.main import app

client = TestClient(app)


def test_get_class_info_endpoint():
    res = client.get("/api/class-info")
    assert res.status_code == 200
    data = res.json()
    assert "classes" in data
    assert data["classes"] == ["N", "S", "V", "F", "Q"]
    assert data["class_names"]["N"] == "Normal and related (N)"
    assert "symbols" not in data or "symbol_map" in data
    assert "L" in data["symbol_map"]["N"]


def test_get_pipeline_facts_endpoint():
    res = client.get("/api/pipeline-facts")
    assert res.status_code == 200
    data = res.json()
    assert data["sampling_frequency_hz"] == 360
    assert data["records"]["evaluated_records_count"] == 43
    assert data["records"]["excluded_records_count"] == 5
    assert "202" in data["records"]["excluded_records"]
    assert data["windows"]["phase2_offline"]["post_r_delay_ms"] == 302.8
    assert data["windows"]["phase4_causal"]["post_r_delay_ms"] == 0.0


def test_get_risk_config_endpoint():
    res = client.get("/api/risk-config")
    assert res.status_code == 200
    data = res.json()
    assert "model_severity_weights" in data
    assert "risk_formula_weights" in data
    assert "thresholds" in data
