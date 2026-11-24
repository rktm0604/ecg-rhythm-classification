import pytest
from dashboard_web.backend.app.artifacts import ArtifactStore
from dashboard_web.backend.app.errors import (
    ModelNotFoundError,
    InvalidFilterError,
)


@pytest.fixture
def store():
    s = ArtifactStore()
    s.load_artifacts()
    return s


def test_artifact_store_phase2_summary(store):
    summary = store.get_phase2_summary()
    assert summary["total_test_beats"] == 45673
    assert summary["total_validation_beats"] == 11731
    assert len(summary["fit_records"]) == 18
    assert len(summary["validation_records"]) == 5
    assert len(summary["test_records"]) == 20

    rf = summary["models"]["Random Forest"]
    assert round(rf["macro_f1"], 4) == 0.3860
    assert round(rf["accuracy"] * 100, 2) == 94.44

    cnn = summary["models"]["1D-CNN"]
    assert round(cnn["macro_f1"], 4) == 0.2855
    assert round(cnn["accuracy"] * 100, 2) == 73.35


def test_artifact_store_model_comparison(store):
    comp = store.get_model_comparison_list()
    assert len(comp["models"]) == 4
    assert set(comp["models"]) == {
        "Random Forest",
        "1D-CNN",
        "Majority baseline",
        "RR-only Logistic Regression",
    }
    assert len(comp["comparisons"]) == 8  # 4 models * 2 splits


def test_artifact_store_model_detail(store):
    detail = store.get_model_detail("Random Forest")
    assert detail["model_name"] == "Random Forest"
    assert detail["labels"] == ["N", "S", "V", "F", "Q"]
    assert "confusion" in detail["final_test"]
    assert len(detail["final_test"]["confusion"]) == 5

    # Check minority class metrics: Q and F have 0 recall in RF test
    report = detail["final_test"]["report"]
    assert report["Q"]["recall"] == 0.0
    assert report["Q"]["support"] == 7
    assert report["F"]["recall"] == 0.0
    assert report["F"]["support"] == 387


def test_artifact_store_unknown_model_raises(store):
    with pytest.raises(ModelNotFoundError) as exc_info:
        store.get_model_detail("NonExistentModel")
    assert exc_info.value.code == "MODEL_NOT_FOUND"
    assert exc_info.value.status_code == 404


def test_artifact_store_predictions_filter(store):
    # True class Q across all records: exactly 7 rows
    res_q = store.get_predictions(true_class="Q")
    assert res_q["total_matching"] == 7
    assert len(res_q["rows"]) == 7
    for row in res_q["rows"]:
        assert row["true_class"] == "Q"

    # True class Q on record 100: exactly 0 rows
    res_q_100 = store.get_predictions(true_class="Q", record="100")
    assert res_q_100["total_matching"] == 0
    assert len(res_q_100["rows"]) == 0

    # Invalid filters raise InvalidFilterError
    with pytest.raises(InvalidFilterError):
        store.get_predictions(true_class="INVALID_CLASS")

    with pytest.raises(InvalidFilterError):
        store.get_predictions(record="999_NON_EXISTENT")
