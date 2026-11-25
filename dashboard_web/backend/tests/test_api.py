from fastapi.testclient import TestClient
from dashboard_web.backend.app.main import app

client = TestClient(app)


def test_api_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "healthy"
    assert data["phase2_artifacts_present"] is True
    assert data["phase4_artifacts_present"] is True


def test_api_phase2_summary():
    res = client.get("/api/phase2/summary")
    assert res.status_code == 200
    data = res.json()
    assert data["total_test_beats"] == 45673
    assert data["total_validation_beats"] == 11731
    assert data["split_records_count"]["test_records"] == 20

    rf = data["models"]["Random Forest"]
    assert round(rf["macro_f1"], 4) == 0.3860
    assert round(rf["accuracy"] * 100, 2) == 94.44

    cnn = data["models"]["1D-CNN"]
    assert round(cnn["macro_f1"], 4) == 0.2855
    assert round(cnn["accuracy"] * 100, 2) == 73.35


def test_api_phase2_models_list():
    res = client.get("/api/phase2/models")
    assert res.status_code == 200
    data = res.json()
    assert "Random Forest" in data["models"]
    assert "1D-CNN" in data["models"]
    assert len(data["comparisons"]) == 8


def test_api_phase2_model_detail():
    res = client.get("/api/phase2/models/Random%20Forest")
    assert res.status_code == 200
    data = res.json()
    assert data["model_name"] == "Random Forest"
    assert data["labels"] == ["N", "S", "V", "F", "Q"]
    assert data["final_test"]["report"]["Q"]["support"] == 7
    assert data["final_test"]["report"]["Q"]["recall"] == 0.0

    # 404 for unknown model
    err_res = client.get("/api/phase2/models/FakeModel")
    assert err_res.status_code == 404
    err_data = err_res.json()
    assert err_data["error"]["code"] == "MODEL_NOT_FOUND"


def test_api_phase4_comparison():
    res = client.get("/api/phase4/comparison")
    assert res.status_code == 200
    data = res.json()
    assert "phase4_results" in data
    assert "comparison" in data

    comp = data["comparison"]
    assert "Random Forest" in comp
    assert "1D-CNN" in comp
    # Check RF causal macro F1
    rf_causal = comp["Random Forest"]["phase4_causal_macro_f1"]
    assert round(rf_causal, 4) == 0.3784
    # Check CNN causal macro F1
    cnn_causal = comp["1D-CNN"]["phase4_causal_macro_f1"]
    assert round(cnn_causal, 4) == 0.3460


def test_api_phase2_predictions_filtering():
    # Filter Q true class across all records
    res_q = client.get("/api/phase2/predictions?true_class=Q")
    assert res_q.status_code == 200
    data_q = res_q.json()
    assert data_q["total_matching"] == 7
    assert len(data_q["rows"]) == 7

    # Filter Q true class on record 100
    res_q_100 = client.get("/api/phase2/predictions?true_class=Q&record=100")
    assert res_q_100.status_code == 200
    data_q_100 = res_q_100.json()
    assert data_q_100["total_matching"] == 0
    assert len(data_q_100["rows"]) == 0

    # Invalid filter validation
    res_invalid = client.get("/api/phase2/predictions?true_class=INVALID")
    assert res_invalid.status_code == 422
    assert res_invalid.json()["error"]["code"] == "INVALID_FILTER_PARAMETER"


def test_api_samples():
    res = client.get("/api/samples")
    assert res.status_code == 200
    data = res.json()
    assert "samples" in data
    # Random Forest returns 8 deterministic presets (covering all 5 classes)
    assert len(data["samples"]) == 8

    # Check normal beat fixture
    normal = next(s for s in data["samples"] if s["true_class"] == "N")
    assert normal["record"] == "100"
    assert normal["beat_number"] == 0
    assert len(normal["waveform"]) == 200
    assert "model predicted" in normal["label"]

    # Check 1D-CNN presets
    res_cnn = client.get("/api/samples?model=1D-CNN")
    assert res_cnn.status_code == 200
    data_cnn = res_cnn.json()
    assert len(data_cnn["samples"]) == 9
