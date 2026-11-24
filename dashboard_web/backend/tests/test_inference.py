import json
from pathlib import Path
import numpy as np
import pytest
from fastapi.testclient import TestClient

from dashboard_web.backend.app.inference import (
    InferenceService,
    compute_normalized_entropy,
    safe_zscore,
    subsample_30,
    CANONICAL_LABELS,
)
from dashboard_web.backend.app.errors import InvalidFilterError
from dashboard_web.backend.app.main import app

client = TestClient(app)
SAMPLES_PATH = Path(__file__).resolve().parents[1] / "sample_beats.json"
ERROR_ANALYSIS_PATH = (
    Path(__file__).resolve().parents[3]
    / "artifacts"
    / "phase2_corrected"
    / "error_analysis"
    / "error_analysis.json"
)
PREDICTIONS_PATH = (
    Path(__file__).resolve().parents[3]
    / "artifacts"
    / "phase2_corrected"
    / "predictions.npz"
)


@pytest.fixture
def service():
    s = InferenceService()
    s.load_models()
    return s


def test_models_loaded_cpu(service):
    assert service.phase2_rf is not None
    assert service.phase2_cnn is not None
    assert service.phase2_rf.n_features_in_ == 34
    if service.phase4_rf is not None:
        assert service.phase4_rf.n_features_in_ == 33


def test_entropy_mathematics():
    # Uniform 5-class distribution must yield maximum normalized entropy H = 1.0
    uniform = np.array([0.2, 0.2, 0.2, 0.2, 0.2])
    assert pytest.approx(compute_normalized_entropy(uniform), abs=1e-5) == 1.0

    # Deterministic peak must yield minimum normalized entropy H = 0.0
    deterministic = np.array([1.0, 0.0, 0.0, 0.0, 0.0])
    assert pytest.approx(compute_normalized_entropy(deterministic), abs=1e-5) == 0.0

    # Intermediate distribution in [0, 1]
    skewed = np.array([0.7, 0.1, 0.1, 0.05, 0.05])
    h = compute_normalized_entropy(skewed)
    assert 0.0 < h < 1.0


def test_preprocessing_and_subsampling():
    dummy = np.arange(200, dtype=np.float32)
    norm = safe_zscore(dummy)
    assert len(norm) == 200
    assert pytest.approx(float(norm.mean()), abs=1e-5) == 0.0
    assert pytest.approx(float(norm.std()), abs=1e-5) == 1.0

    sub = subsample_30(norm)
    assert len(sub) == 30
    assert sub[0] == norm[0]
    assert sub[-1] == norm[-1]


def test_input_validation_errors(service):
    # Empty waveform
    with pytest.raises(InvalidFilterError) as exc_info:
        service.validate_inputs([], rr_prev=250.0, rr_next=250.0, rr_local=250.0)
    assert "empty" in str(exc_info.value).lower()

    # Invalid length (150 samples instead of 200)
    with pytest.raises(InvalidFilterError) as exc_info:
        service.validate_inputs([0.0] * 150, rr_prev=250.0, rr_next=250.0, rr_local=250.0)
    assert "200" in str(exc_info.value)

    # Non-finite values
    with pytest.raises(InvalidFilterError) as exc_info:
        service.validate_inputs([0.0] * 199 + [float("nan")], rr_prev=250.0, rr_next=250.0, rr_local=250.0)
    assert "nan" in str(exc_info.value).lower()

    # Nonpositive rr_prev
    with pytest.raises(InvalidFilterError) as exc_info:
        service.validate_inputs([0.0] * 200, rr_prev=-10.0, rr_next=250.0, rr_local=250.0)
    assert "positive" in str(exc_info.value).lower()

    # Missing rr_next for Phase 2
    with pytest.raises(InvalidFilterError) as exc_info:
        service.validate_inputs([0.0] * 200, rr_prev=250.0, rr_next=None, rr_local=250.0, experiment="phase2_offline")
    assert "rr_next" in str(exc_info.value).lower()


def test_cnn_exact_parity_against_stored_predictions(service):
    """Verify 1D-CNN reproduces exact stored DS2 predictions on representative waveform examples."""
    assert ERROR_ANALYSIS_PATH.is_file()
    assert PREDICTIONS_PATH.is_file()

    ea = json.loads(ERROR_ANALYSIS_PATH.read_text(encoding="utf-8"))
    p2 = np.load(PREDICTIONS_PATH)
    stored_preds = p2["pred_cnn"]

    cnn_examples = ea["representative_examples"]["1D-CNN"]
    assert len(cnn_examples) == 4

    for ex in cnn_examples:
        idx = ex["row_index"]
        wave = ex["waveform"]
        res = service.predict_beat(
            waveform=wave,
            rr_prev=280.0,
            rr_next=280.0,
            rr_local=280.0,
            model_name="1D-CNN",
            experiment="phase2_offline",
        )
        # Verify bit-for-bit exact reproduction of stored prediction
        assert res["predicted_class"] == str(stored_preds[idx])
        assert pytest.approx(sum(res["probabilities"].values()), abs=1e-4) == 1.0


def test_rf_inference_on_sample_fixtures(service):
    """Verify Random Forest classification on committed sample beat fixtures."""
    assert SAMPLES_PATH.is_file()
    samples = json.loads(SAMPLES_PATH.read_text(encoding="utf-8"))

    # 1. Normal Beat (Record 213, Beat 595) -> predicted N
    normal = next(s for s in samples if s["id"] == "sample-normal-213")
    res_normal = service.predict_beat(
        waveform=normal["waveform"],
        rr_prev=normal["rr_prev"],
        rr_next=normal["rr_next"],
        rr_local=normal["rr_local"],
        model_name="Random Forest",
    )
    assert res_normal["predicted_class"] == "N"
    assert res_normal["probabilities"]["N"] > 0.90
    assert pytest.approx(sum(res_normal["probabilities"].values()), abs=1e-4) == 1.0

    # 2. Fusion Beat (Record 213, Beat 1402) -> RF misses F and predicts N
    fusion = next(s for s in samples if s["id"] == "sample-f-213")
    res_f = service.predict_beat(
        waveform=fusion["waveform"],
        rr_prev=fusion["rr_prev"],
        rr_next=fusion["rr_next"],
        rr_local=fusion["rr_local"],
        model_name="Random Forest",
    )
    assert res_f["predicted_class"] == "N"

    # 3. Q Beat (Record 105, Beat 2350) -> RF misses Q and predicts N
    q_beat = next(s for s in samples if s["id"] == "sample-q-105")
    res_q = service.predict_beat(
        waveform=q_beat["waveform"],
        rr_prev=q_beat["rr_prev"],
        rr_next=q_beat["rr_next"],
        rr_local=q_beat["rr_local"],
        model_name="Random Forest",
    )
    assert res_q["predicted_class"] == "N"


def test_analyze_endpoint_post():
    samples = json.loads(SAMPLES_PATH.read_text(encoding="utf-8"))
    normal_beat = samples[0]

    payload = {
        "model": "Random Forest",
        "experiment": "phase2_offline",
        "waveform": normal_beat["waveform"],
        "rr_prev": normal_beat["rr_prev"],
        "rr_next": normal_beat["rr_next"],
        "rr_local": normal_beat["rr_local"],
    }

    res = client.post("/api/analyze", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["model_name"] == "Random Forest"
    assert data["predicted_class"] in CANONICAL_LABELS
    assert len(data["probabilities"]) == 5
    assert 0.0 <= data["normalized_entropy"] <= 1.0
    assert len(data["normalized_waveform"]) == 200

    # Phase 4 field assertions
    assert "waveform_analysis" in data
    assert "risk" in data
    assert "model_reliability" in data
    assert data["risk"]["risk_level"] in ["LOW", "MODERATE", "HIGH", "INCONCLUSIVE"]
    assert "model_severity_A" in data["risk"]["components"]
    assert data["model_reliability"]["predicted_class"] == data["predicted_class"]

    # Sequence mode assertion
    seq_payload = {
        "model": "Random Forest",
        "experiment": "phase2_offline",
        "sequence": [
            {
                "waveform": normal_beat["waveform"],
                "rr_prev": normal_beat["rr_prev"],
                "rr_next": normal_beat["rr_next"],
                "rr_local": normal_beat["rr_local"],
            },
            {
                "waveform": normal_beat["waveform"],
                "rr_prev": normal_beat["rr_prev"],
                "rr_next": normal_beat["rr_next"],
                "rr_local": normal_beat["rr_local"],
            },
        ],
    }
    seq_res = client.post("/api/analyze", json=seq_payload)
    assert seq_res.status_code == 200
    seq_data = seq_res.json()
    assert seq_data["sequence_summary"] is not None
    assert seq_data["sequence_summary"]["total_beats"] == 2
    assert seq_data["sequence_summary"]["ectopic_burden"] == 0.0

    # Inconclusive flatline assertion
    flat_payload = dict(payload)
    flat_payload["waveform"] = [1.0] * 200
    flat_res = client.post("/api/analyze", json=flat_payload)
    assert flat_res.status_code == 200
    flat_data = flat_res.json()
    assert flat_data["waveform_analysis"]["quality"]["is_inconclusive"] is True
    assert flat_data["risk"]["risk_level"] == "INCONCLUSIVE"

    # Error case: wrong waveform length
    bad_payload = dict(payload)
    bad_payload["waveform"] = [0.0] * 50
    err_res = client.post("/api/analyze", json=bad_payload)
    assert err_res.status_code == 422
    assert err_res.json()["error"]["code"] == "INVALID_FILTER_PARAMETER"

