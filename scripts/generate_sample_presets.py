#!/usr/bin/env python3
"""
Generate deterministic sample presets for Check a Heartbeat (CR-02).

Deterministic Rule:
For each model ('Random Forest', '1D-CNN') and each true class N, S, V, F, Q:
1. First row (sorted by record, beat_number) correctly predicted (y_test == pred).
2. First row (sorted by record, beat_number) mispredicted (y_test != pred), if one exists.

Outputs: dashboard_web/backend/sample_presets.json
"""

import json
import sys
from pathlib import Path
import numpy as np

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
import pipeline

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "dashboard_web" / "backend"
PREDS_FILE = PROJECT_ROOT / "artifacts" / "phase2_corrected" / "predictions.npz"

CLASSES = ["N", "S", "V", "F", "Q"]
MODELS = {
    "Random Forest": "pred_rf",
    "1D-CNN": "pred_cnn",
}


def main():
    print(f"Loading predictions from {PREDS_FILE}...")
    npz = np.load(PREDS_FILE)
    y_test = npz["y_test"]
    record_test = npz["record_test"]
    beat_number_test = npz["beat_number_test"]

    # Lexicographical sort by (record, beat_number)
    # np.lexsort takes keys in reverse order of significance: (secondary, primary)
    sort_idx = np.lexsort((beat_number_test, record_test))

    # Cache extracted records so we don't re-read WFDB files multiple times
    record_cache = {}

    def get_beat(record_id: str, beat_idx: int):
        if record_id not in record_cache:
            signal, positions, symbols = pipeline._read_record(record_id)
            rows, *_ = pipeline.extract_record_beats(signal, positions, symbols)
            record_cache[record_id] = rows
        rows = record_cache[record_id]
        if beat_idx >= len(rows):
            raise IndexError(f"Beat index {beat_idx} out of range for record {record_id} ({len(rows)} beats)")
        return rows[beat_idx]

    presets_by_model = {}

    for model_name, pred_key in MODELS.items():
        preds = npz[pred_key]
        model_presets = []

        print(f"\nProcessing presets for model: {model_name}")

        for c in CLASSES:
            # 1. First correctly predicted beat
            correct_candidates = [
                i for i in sort_idx if y_test[i] == c and preds[i] == c
            ]
            if correct_candidates:
                idx = correct_candidates[0]
                rec = str(record_test[idx])
                b_num = int(beat_number_test[idx])
                pred_c = str(preds[idx])
                raw_beat = get_beat(rec, b_num)

                chip_label = f"true {c} - record {rec} - beat {b_num} - model predicted {pred_c}"
                item_id = f"{model_name.lower().replace(' ', '-')}-true-{c}-correct-{rec}-{b_num}"
                model_presets.append({
                    "id": item_id,
                    "label": chip_label,
                    "model": model_name,
                    "category": "correct",
                    "record": rec,
                    "beat_number": b_num,
                    "true_class": c,
                    "predicted_class": pred_c,
                    "rr_prev": float(raw_beat["rr_prev"]),
                    "rr_next": float(raw_beat["rr_next"]),
                    "rr_local": float(raw_beat["rr_local"]),
                    "waveform": [float(x) for x in raw_beat["wave"]],
                })
                print(f"  [+] {chip_label}")
            else:
                print(f"  [-] No correct beat found for class {c}")

            # 2. First mispredicted beat
            mis_candidates = [
                i for i in sort_idx if y_test[i] == c and preds[i] != c
            ]
            if mis_candidates:
                idx = mis_candidates[0]
                rec = str(record_test[idx])
                b_num = int(beat_number_test[idx])
                pred_c = str(preds[idx])
                raw_beat = get_beat(rec, b_num)

                chip_label = f"true {c} - record {rec} - beat {b_num} - model predicted {pred_c}"
                item_id = f"{model_name.lower().replace(' ', '-')}-true-{c}-mispredicted-{rec}-{b_num}"
                model_presets.append({
                    "id": item_id,
                    "label": chip_label,
                    "model": model_name,
                    "category": "mispredicted",
                    "record": rec,
                    "beat_number": b_num,
                    "true_class": c,
                    "predicted_class": pred_c,
                    "rr_prev": float(raw_beat["rr_prev"]),
                    "rr_next": float(raw_beat["rr_next"]),
                    "rr_local": float(raw_beat["rr_local"]),
                    "waveform": [float(x) for x in raw_beat["wave"]],
                })
                print(f"  [+] {chip_label}")
            else:
                print(f"  [-] No mispredicted beat found for class {c}")

        presets_by_model[model_name] = model_presets

    out_file = BACKEND_DIR / "sample_presets.json"
    with open(out_file, "w") as f:
        json.dump(presets_by_model, f, indent=2)

    # Also write default list (Random Forest) to sample_beats.json for backward compatibility
    compat_file = BACKEND_DIR / "sample_beats.json"
    with open(compat_file, "w") as f:
        json.dump(presets_by_model["Random Forest"], f, indent=2)

    print(f"\nSaved {len(presets_by_model['Random Forest'])} RF presets and {len(presets_by_model['1D-CNN'])} 1D-CNN presets to {out_file}")
    print(f"Saved backward compatible default list to {compat_file}")


if __name__ == "__main__":
    main()
