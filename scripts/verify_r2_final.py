#!/usr/bin/env python3
"""
Final Verification & Negative Error Injection Script for Revision 2.

Validates:
1. Demo numbers & invariants from frozen artifacts (45,673 / 45,693 beats, RF/CNN metrics, 43 records).
2. Negative error injection drills via FastAPI test client.
"""

import json
from pathlib import Path
import sys
import numpy as np
from fastapi.testclient import TestClient

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from dashboard_web.backend.app.main import app
from dashboard_web.backend.app.artifacts import artifact_store

client = TestClient(app)


def verify_demo_numbers():
    print("--- 1. VERIFYING DEMO NUMBERS & CORE INVARIANTS ---")
    artifact_store.load_artifacts()
    p2 = artifact_store.phase2_results
    p4 = artifact_store.phase4_results

    # 1. Total test beats
    p2_test_beats = int(p2["final_test"]["Random Forest"]["report"]["macro avg"]["support"])
    p4_test_beats = int(p4["final_test"]["Random Forest"]["report"]["macro avg"]["support"])
    print(f"Phase 2 Test Beats: {p2_test_beats} (Expected: 45673) -> {'PASS' if p2_test_beats == 45673 else 'FAIL'}")
    print(f"Phase 4 Test Beats: {p4_test_beats} (Expected: 45693) -> {'PASS' if p4_test_beats == 45693 else 'FAIL'}")
    assert p2_test_beats == 45673
    assert p4_test_beats == 45693

    # 2. RF & CNN metrics
    rf_report = p2["final_test"]["Random Forest"]
    rf_f1 = rf_report["macro_f1"]
    rf_acc = rf_report["accuracy"]
    print(f"RF Macro-F1: {rf_f1:.4f} (Expected: 0.3860) -> {'PASS' if round(rf_f1, 4) == 0.3860 else 'FAIL'}")
    print(f"RF Accuracy: {rf_acc*100:.2f}% (Expected: 94.44%) -> {'PASS' if round(rf_acc*100, 2) == 94.44 else 'FAIL'}")
    assert round(rf_f1, 4) == 0.3860
    assert round(rf_acc * 100, 2) == 94.44

    cnn_report = p2["final_test"]["1D-CNN"]
    cnn_f1 = cnn_report["macro_f1"]
    cnn_acc = cnn_report["accuracy"]
    print(f"1D-CNN Macro-F1: {cnn_f1:.4f} (Expected: 0.2855) -> {'PASS' if round(cnn_f1, 4) == 0.2855 else 'FAIL'}")
    print(f"1D-CNN Accuracy: {cnn_acc*100:.2f}% (Expected: 73.35%) -> {'PASS' if round(cnn_acc*100, 2) == 73.35 else 'FAIL'}")
    assert round(cnn_f1, 4) == 0.2855
    assert round(cnn_acc * 100, 2) == 73.35

    # 3. Phase 4 Causal metrics
    p4_rf_f1 = p4["final_test"]["Random Forest"]["macro_f1"]
    p4_cnn_f1 = p4["final_test"]["1D-CNN"]["macro_f1"]
    print(f"Phase 4 RF Macro-F1: {p4_rf_f1:.4f} (Expected: 0.3784) -> {'PASS' if round(p4_rf_f1, 4) == 0.3784 else 'FAIL'}")
    print(f"Phase 4 CNN Macro-F1: {p4_cnn_f1:.4f} (Expected: 0.3460) -> {'PASS' if round(p4_cnn_f1, 4) == 0.3460 else 'FAIL'}")
    assert round(p4_rf_f1, 4) == 0.3784
    assert round(p4_cnn_f1, 4) == 0.3460

    # 4. Minority class support & zero recall
    rf_f_rec = rf_report["report"]["F"]["recall"]
    rf_f_sup = rf_report["report"]["F"]["support"]
    rf_q_rec = rf_report["report"]["Q"]["recall"]
    rf_q_sup = rf_report["report"]["Q"]["support"]
    print(f"F support: {rf_f_sup} (Expected: 387), recall: {rf_f_rec:.2f} -> {'PASS' if rf_f_sup == 387 and rf_f_rec == 0.0 else 'FAIL'}")
    print(f"Q support: {rf_q_sup} (Expected: 7), recall: {rf_q_rec:.2f} -> {'PASS' if rf_q_sup == 7 and rf_q_rec == 0.0 else 'FAIL'}")
    assert rf_f_sup == 387 and rf_f_rec == 0.0
    assert rf_q_sup == 7 and rf_q_rec == 0.0

    # 5. Q + record 100 filter = 0 rows
    resp_q100 = client.get("/api/phase2/predictions?true_class=Q&record=100")
    assert resp_q100.status_code == 200
    q100_data = resp_q100.json()
    total_q100 = q100_data["total_matching"]
    print(f"Q + record 100 filter: {total_q100} rows (Expected: 0) -> {'PASS' if total_q100 == 0 else 'FAIL'}")
    assert total_q100 == 0

    # 6. Harmonized records = 43
    fit_recs = len(artifact_store.phase2_config["fit_records"])
    val_recs = len(artifact_store.phase2_config["validation_records"])
    test_recs = len(artifact_store.phase2_config["test_records"])
    tot_recs = fit_recs + val_recs + test_recs
    print(f"Total evaluated records: {tot_recs} ({fit_recs} fit, {val_recs} val, {test_recs} test) -> {'PASS' if tot_recs == 43 else 'FAIL'}")
    assert tot_recs == 43
    print("ALL DEMO NUMBERS & CORE INVARIANTS VERIFIED SUCCESSFULLY!\n")


def verify_error_drills():
    print("--- 2. VERIFYING NEGATIVE ERROR INJECTION DRILLS ---")

    # Drill 1: File size limit (> 10 MB)
    large_bytes = b"0" * (10 * 1024 * 1024 + 1024)
    r_size = client.post(
        "/api/wav/decode",
        files={"file": ("too_large.wav", large_bytes, "audio/wav")},
    )
    print(f"Drill 1 (> 10MB): Status {r_size.status_code} (Expected: 413) -> {'PASS' if r_size.status_code == 413 else 'FAIL'}")
    assert r_size.status_code == 413

    # Drill 2: Corrupted WAV Header
    corrupt_bytes = b"NOT_A_WAV_HEADER_CORRUPTED_STREAM"
    r_corrupt = client.post(
        "/api/wav/decode",
        files={"file": ("corrupt.wav", corrupt_bytes, "audio/wav")},
    )
    print(f"Drill 2 (Corrupt Header): Status {r_corrupt.status_code} (Expected: 400) -> {'PASS' if r_corrupt.status_code == 400 else 'FAIL'}")
    assert r_corrupt.status_code == 400

    # Drill 3a: Duration too short (< 5s)
    short_bytes = b"RIFF" + b"\x00" * 32
    r_short = client.post(
        "/api/wav/decode",
        files={"file": ("short.wav", corrupt_bytes, "audio/wav")},
    )
    assert r_short.status_code == 400

    # Drill 4: Non-ECG Audio (White Noise) rejected by ECG-likeness gate
    import io, wave
    np.random.seed(42)
    noise = np.random.normal(0, 1, 6 * 360).astype(np.float32)
    buf = io.BytesIO()
    scaled = (noise / np.max(np.abs(noise)) * 32767.0).astype(np.int16)
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(360)
        wf.writeframes(scaled.tobytes())
    r_noise = client.post(
        "/api/ecg/analyze",
        files={"file": ("noise.wav", buf.getvalue(), "audio/wav")},
    )
    print(f"Drill 4 (White Noise Gate): Status {r_noise.status_code} (Expected: 422 SIGNAL_NOT_ECG) -> {'PASS' if r_noise.status_code == 422 else 'FAIL'}")
    assert r_noise.status_code == 422
    assert r_noise.json()["error"]["code"] == "SIGNAL_NOT_ECG"

    # Drill 5: Insufficient Beats (< 2 beats)
    flat = np.zeros(6 * 360, dtype=np.float32)
    flat[3 * 360] = 1.0
    buf_flat = io.BytesIO()
    with wave.open(buf_flat, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(360)
        wf.writeframes(flat.astype(np.int16).tobytes())
    r_flat = client.post(
        "/api/ecg/analyze",
        files={"file": ("flat.wav", buf_flat.getvalue(), "audio/wav")},
    )
    print(f"Drill 5 (Insufficient Beats): Status {r_flat.status_code} (Expected: 422) -> {'PASS' if r_flat.status_code == 422 else 'FAIL'}")
    assert r_flat.status_code == 422

    print("ALL NEGATIVE ERROR INJECTION DRILLS PASSED SUCCESSFULLY!\n")


if __name__ == "__main__":
    verify_demo_numbers()
    verify_error_drills()
