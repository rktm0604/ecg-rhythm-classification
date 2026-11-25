"""
Generates class_info.json and pipeline_facts.json directly from pipeline.py
and artifacts/phase2_corrected/experiment_config.json to serve as single
source of truth for both backend and frontend.
"""
import json
from pathlib import Path
from collections import defaultdict

import pipeline

REPO_ROOT = Path(__file__).resolve().parents[1]

def generate_metadata():
    # 1. Invert LABEL_MAP to get symbols per AAMI class
    class_symbols = defaultdict(list)
    for sym, cls in pipeline.LABEL_MAP.items():
        class_symbols[cls].append(sym)

    class_names = {
        "N": "Normal and related (N)",
        "S": "Supraventricular ectopic (S)",
        "V": "Ventricular ectopic (V)",
        "F": "Fusion of ventricular and normal (F)",
        "Q": "Unknown or unclassifiable (Q)",
    }

    class_descriptions = {
        "N": "Normal sinus beats, left/right bundle branch blocks, atrial escape, nodal escape",
        "S": "Atrial premature, aberrated atrial premature, nodal premature, supraventricular premature",
        "V": "Premature ventricular contraction, ventricular escape",
        "F": "Fusion of ventricular and normal beat",
        "Q": "Paced beat, fusion of paced and normal, unclassifiable beat",
    }

    class_info = {
        "classes": pipeline.LABELS,
        "class_names": class_names,
        "class_descriptions": class_descriptions,
        "symbol_map": {cls: sorted(class_symbols[cls]) for cls in pipeline.LABELS},
        "raw_label_map": pipeline.LABEL_MAP,
    }

    # 2. Pipeline facts from config and code
    exp_config_file = REPO_ROOT / "artifacts" / "phase2_corrected" / "experiment_config.json"
    with open(exp_config_file, "r") as f:
        exp_cfg = json.load(f)

    pipeline_facts = {
        "sampling_frequency_hz": pipeline.FS,
        "records": {
            "total_mitdb_records": 48,
            "evaluated_records_count": 43,
            "excluded_records_count": 5,
            "excluded_records": ["102", "104", "107", "202", "217"],
            "exclusion_reasons": {
                "paced": ["102", "104", "107", "217"],
                "subject_overlap": ["202"]
            },
            "split_description": "patient-independent DS1/DS2-style split adapted from de Chazal et al. (2004)",
            "splits": {
                "ds1_fit": exp_cfg.get("fit_records", []),
                "ds1_val": exp_cfg.get("val_records", []),
                "ds2_test": exp_cfg.get("test_records", [])
            }
        },
        "windows": {
            "phase2_offline": {
                "pre_r_samples": 90,
                "r_peak_sample_index": 90,
                "post_r_samples": 109,
                "total_samples": 200,
                "duration_ms": round((200 / pipeline.FS) * 1000, 1),
                "post_r_delay_ms": round((109 / pipeline.FS) * 1000, 1),
                "range_notation": "[R-90..R+109]",
                "description": "Standard offline/delayed window (90 samples before R, 109 after R, 200 total)"
            },
            "phase4_causal": {
                "pre_r_samples": 199,
                "post_r_samples": 0,
                "total_samples": 200,
                "duration_ms": round((200 / pipeline.FS) * 1000, 1),
                "post_r_delay_ms": 0.0,
                "range_notation": "[R-199..R]",
                "description": "Strictly causal window ending exactly at the detected R-peak"
            }
        },
        "models": {
            "random_forest": {
                "name": "Random Forest",
                "macro_f1_ds2": 0.3860,
                "accuracy_ds2": 0.9444,
                "macro_f1_ds1_val": 0.5487,
                "accuracy_ds1_val": 0.9431
            },
            "cnn_1d": {
                "name": "1D-CNN",
                "macro_f1_ds2": 0.2855,
                "accuracy_ds2": 0.7335,
                "macro_f1_ds1_val": 0.4077,
                "accuracy_ds1_val": 0.8174
            },
            "majority_baseline": {
                "name": "Majority Baseline",
                "macro_f1_ds2": 0.1873,
                "accuracy_ds2": 0.8824
            },
            "rr_baseline": {
                "name": "RR-only Logistic Regression",
                "macro_f1_ds2": 0.2312,
                "accuracy_ds2": 0.8810
            }
        },
        "disclaimer": "Academic research prototype. Not a medical device. Not for diagnosis, screening, or treatment."
    }

    # Save to backend
    backend_dir = REPO_ROOT / "dashboard_web" / "backend"
    with open(backend_dir / "class_info.json", "w") as f:
        json.dump(class_info, f, indent=2)
    with open(backend_dir / "pipeline_facts.json", "w") as f:
        json.dump(pipeline_facts, f, indent=2)

    # Save to frontend
    frontend_data_dir = REPO_ROOT / "dashboard_web" / "frontend" / "src" / "data"
    frontend_data_dir.mkdir(parents=True, exist_ok=True)
    with open(frontend_data_dir / "class_info.json", "w") as f:
        json.dump(class_info, f, indent=2)
    with open(frontend_data_dir / "pipeline_facts.json", "w") as f:
        json.dump(pipeline_facts, f, indent=2)

    print("Metadata generated successfully for backend and frontend.")

if __name__ == "__main__":
    generate_metadata()
