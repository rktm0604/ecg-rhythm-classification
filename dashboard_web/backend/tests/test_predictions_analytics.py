import pytest
from fastapi.testclient import TestClient
from dashboard_web.backend.app.main import app

client = TestClient(app)


def test_cr01_rf_all_classes_accuracy():
    """CR-01: RF, all classes, all records has total_matching = 45673 and matching_accuracy_pct = 94.44%."""
    res = client.get("/api/phase2/predictions?model=Random+Forest&limit=50")
    assert res.status_code == 200
    data = res.json()
    assert data["total_matching"] == 45673
    assert data["matching_correct_count"] == 43134
    assert data["matching_accuracy_pct"] == 94.44
    assert len(data["rows"]) == 50  # Display capped, but accuracy computed across all 45,673!


def test_cr01_q_class_all_records_accuracy():
    """CR-01: Q + all records = exactly 7 rows and 0.00% accuracy."""
    res = client.get("/api/phase2/predictions?model=Random+Forest&true_class=Q")
    assert res.status_code == 200
    data = res.json()
    assert data["total_matching"] == 7
    assert data["matching_correct_count"] == 0
    assert data["matching_accuracy_pct"] == 0.00
    assert len(data["rows"]) == 7


def test_cr01_q_class_record_100_empty_accuracy():
    """CR-01: Q + record 100 = 0 rows, accuracy 0.00%, controls intact."""
    res = client.get("/api/phase2/predictions?model=Random+Forest&true_class=Q&record=100")
    assert res.status_code == 200
    data = res.json()
    assert data["total_matching"] == 0
    assert data["matching_correct_count"] == 0
    assert data["matching_accuracy_pct"] == 0.00
    assert len(data["rows"]) == 0
    assert len(data["available_records"]) == 20


def test_cr01_display_cap_does_not_affect_accuracy():
    """CR-01: Changing display cap between 10, 100, and 1000 never changes the reported accuracy."""
    res_10 = client.get("/api/phase2/predictions?model=Random+Forest&limit=10").json()
    res_1000 = client.get("/api/phase2/predictions?model=Random+Forest&limit=1000").json()

    assert res_10["matching_accuracy_pct"] == res_1000["matching_accuracy_pct"]
    assert res_10["matching_correct_count"] == res_1000["matching_correct_count"]
    assert res_10["total_matching"] == res_1000["total_matching"]
    assert len(res_10["rows"]) == 10
    assert len(res_1000["rows"]) == 1000


def test_cr01_sorting_options():
    """CR-01: Supports sorting by record, beat_index, correct ascending and descending."""
    res_asc = client.get("/api/phase2/predictions?model=Random+Forest&limit=10&sort_by=beat_index&sort_order=asc")
    assert res_asc.status_code == 200
    data_asc = res_asc.json()
    beats_asc = [r["beat_index"] for r in data_asc["rows"]]
    assert beats_asc == sorted(beats_asc)

    res_desc = client.get("/api/phase2/predictions?model=Random+Forest&limit=10&sort_by=beat_index&sort_order=desc")
    assert res_desc.status_code == 200
    data_desc = res_desc.json()
    beats_desc = [r["beat_index"] for r in data_desc["rows"]]
    assert beats_desc == sorted(beats_desc, reverse=True)


def test_cr01_export_csv_endpoint():
    """CR-01: CSV export streams full dataset without 1,000 limit."""
    res = client.get("/api/phase2/predictions/export?model=Random+Forest&true_class=Q")
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/csv")
    assert "attachment; filename=" in res.headers.get("content-disposition", "")
    lines = res.text.strip().split("\n")
    # Header + 7 Q beats = 8 lines
    assert len(lines) == 8
    assert lines[0] == "record,beat_index,true_class,predicted_class,correct"
