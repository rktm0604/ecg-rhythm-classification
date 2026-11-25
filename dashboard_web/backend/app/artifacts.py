import json
from pathlib import Path
from typing import Any
import numpy as np

from .config import settings
from .errors import (
    ArtifactNotFoundError,
    ArtifactSchemaError,
    ModelNotFoundError,
    Phase4ComparisonNotFoundError,
    InvalidFilterError,
)

CANONICAL_LABELS = ["N", "S", "V", "F", "Q"]
MODEL_PRED_KEY_MAP = {
    "Random Forest": "pred_rf",
    "1D-CNN": "pred_cnn",
    "Majority baseline": "pred_majority",
    "RR-only Logistic Regression": "pred_rr",
}


class ArtifactStore:
    """Manages reading, caching, and schema validation of saved ML artifacts."""

    def __init__(self):
        self._is_loaded = False
        self.phase2_results: dict[str, Any] = {}
        self.phase2_config: dict[str, Any] = {}
        self.phase2_predictions: dict[str, np.ndarray] = {}

        self.phase4_available = False
        self.phase4_results: dict[str, Any] = {}
        self.phase4_comparison: dict[str, Any] = {}
        self.phase4_error_message: str | None = None

        # Cached lists
        self.ds2_unique_records: list[str] = []

    def load_artifacts(self, reload: bool = False):
        if self._is_loaded and not reload:
            return

        self._load_phase2()
        self._load_phase4()
        self._is_loaded = True

    def _load_phase2(self):
        """Load and validate Phase 2 corrected experiment artifacts."""
        p2_dir = settings.phase2_dir
        results_path = p2_dir / "results.json"
        config_path = p2_dir / "experiment_config.json"
        pred_path = p2_dir / "predictions.npz"

        missing = [str(p) for p in (results_path, config_path, pred_path) if not p.is_file()]
        if missing:
            raise ArtifactNotFoundError(
                message=f"Missing Phase 2 artifact files: {', '.join(missing)}",
                details={"missing_files": missing, "phase2_dir": str(p2_dir)},
            )

        try:
            self.phase2_results = json.loads(results_path.read_text(encoding="utf-8"))
            self.phase2_config = json.loads(config_path.read_text(encoding="utf-8"))
        except Exception as exc:
            raise ArtifactSchemaError(
                message=f"Could not parse Phase 2 JSON artifacts: {exc}",
                details={"error": str(exc)},
            ) from exc

        try:
            with np.load(pred_path, allow_pickle=False) as npz:
                self.phase2_predictions = {k: npz[k] for k in npz.files}
        except Exception as exc:
            raise ArtifactSchemaError(
                message=f"Could not load Phase 2 predictions.npz: {exc}",
                details={"error": str(exc)},
            ) from exc

        # Validate row alignment and schema
        self._validate_phase2_schema()

    def _validate_phase2_schema(self):
        """Validate Phase 2 row alignments, counts, and model keys."""
        # Check results structure
        for section in ("config", "validation", "final_test"):
            if section not in self.phase2_results:
                raise ArtifactSchemaError(f"Missing '{section}' in phase2 results.json")

        # Check required prediction keys and shapes
        p = self.phase2_predictions
        expected_test_len = 45673
        expected_val_len = 11731

        required_test_keys = [
            "y_test", "record_test", "beat_number_test",
            "pred_rf", "pred_cnn", "pred_majority", "pred_rr",
            "proba_rf", "proba_cnn"
        ]
        required_val_keys = [
            "y_validation", "record_validation",
            "pred_rf_validation", "pred_cnn_validation"
        ]

        for k in required_test_keys:
            if k not in p:
                raise ArtifactSchemaError(f"Missing key '{k}' in predictions.npz")
            if len(p[k]) != expected_test_len:
                raise ArtifactSchemaError(
                    f"Array length mismatch for '{k}': expected {expected_test_len}, got {len(p[k])}"
                )

        for k in required_val_keys:
            if k not in p:
                raise ArtifactSchemaError(f"Missing validation key '{k}' in predictions.npz")
            if len(p[k]) != expected_val_len:
                raise ArtifactSchemaError(
                    f"Array length mismatch for '{k}': expected {expected_val_len}, got {len(p[k])}"
                )

        if p["proba_rf"].shape != (expected_test_len, 5):
            raise ArtifactSchemaError(f"proba_rf shape {p['proba_rf'].shape} != ({expected_test_len}, 5)")
        if p["proba_cnn"].shape != (expected_test_len, 5):
            raise ArtifactSchemaError(f"proba_cnn shape {p['proba_cnn'].shape} != ({expected_test_len}, 5)")

        # Unique records
        self.ds2_unique_records = sorted(list(set(p["record_test"].astype(str))))
        if len(self.ds2_unique_records) != 20:
            raise ArtifactSchemaError(f"Expected 20 DS2 test records, found {len(self.ds2_unique_records)}")

    def _load_phase4(self):
        """Load Phase 4 causal artifacts; failures are isolated to Phase 4 view."""
        p4_dir = settings.phase4_dir
        results_path = p4_dir / "results.json"
        comp_path = p4_dir / "comparison.json"

        if not results_path.is_file() or not comp_path.is_file():
            self.phase4_available = False
            self.phase4_error_message = (
                f"Phase 4 comparison artifacts missing in {p4_dir}."
            )
            return

        try:
            self.phase4_results = json.loads(results_path.read_text(encoding="utf-8"))
            self.phase4_comparison = json.loads(comp_path.read_text(encoding="utf-8"))
            self.phase4_available = True
            self.phase4_error_message = None
        except Exception as exc:
            self.phase4_available = False
            self.phase4_error_message = f"Failed to load or parse Phase 4 artifacts: {exc}"

    # Query Methods
    def get_phase2_summary(self) -> dict[str, Any]:
        self.load_artifacts()
        c = self.phase2_config
        r = self.phase2_results

        models_summary = {
            "Random Forest": {
                "macro_f1": float(r["final_test"]["Random Forest"]["macro_f1"]),
                "accuracy": float(r["final_test"]["Random Forest"]["accuracy"]),
            },
            "1D-CNN": {
                "macro_f1": float(r["final_test"]["1D-CNN"]["macro_f1"]),
                "accuracy": float(r["final_test"]["1D-CNN"]["accuracy"]),
            },
        }

        minority_warnings = [
            "Minority-class performance is limited in DS2: F support is 387 and Q support is 7.",
            "Random Forest achieved 0.00 recall for both F and Q; 1D-CNN achieved 0.00 recall for Q.",
            "High overall accuracy (RF 94.44%) is dominated by majority class N (40,300 beats, 88.24% of test set).",
        ]

        return {
            "total_test_beats": len(self.phase2_predictions["y_test"]),
            "total_validation_beats": len(self.phase2_predictions["y_validation"]),
            "models": models_summary,
            "split_records_count": {
                "fit_records": len(c["fit_records"]),
                "validation_records": len(c["validation_records"]),
                "test_records": len(c["test_records"]),
            },
            "fit_records": c["fit_records"],
            "validation_records": c["validation_records"],
            "test_records": c["test_records"],
            "class_counts": {
                "fit": c["fit_class_counts"],
                "validation": c["validation_class_counts"],
                "test": c["test_class_counts"],
                "total_corrected": c["all_corrected_counts"],
            },
            "minority_warnings": minority_warnings,
        }

    def get_model_comparison_list(self) -> dict[str, Any]:
        self.load_artifacts()
        r = self.phase2_results

        rows = []
        models = list(r["final_test"].keys())
        for split_name, split_data in (("DS1 validation", r["validation"]), ("DS2 final test", r["final_test"])):
            for model_name, metrics in split_data.items():
                rows.append({
                    "split": split_name,
                    "model": model_name,
                    "macro_f1": float(metrics["macro_f1"]),
                    "accuracy": float(metrics["accuracy"]),
                })

        return {
            "models": models,
            "comparisons": rows,
        }

    def get_model_detail(self, model_name: str) -> dict[str, Any]:
        self.load_artifacts()
        r = self.phase2_results
        available = list(r["final_test"].keys())
        if model_name not in r["final_test"]:
            raise ModelNotFoundError(model_name, available)

        return {
            "model_name": model_name,
            "labels": CANONICAL_LABELS,
            "validation": r["validation"].get(model_name, {}),
            "final_test": r["final_test"][model_name],
        }

    def get_phase4_comparison(self) -> dict[str, Any]:
        self.load_artifacts()
        if not self.phase4_available:
            raise Phase4ComparisonNotFoundError(
                message=self.phase4_error_message or "Phase 4 comparison data is currently unavailable."
            )

        return {
            "phase4_results": self.phase4_results,
            "comparison": self.phase4_comparison,
        }

    def get_predictions(
        self,
        model: str = "Random Forest",
        true_class: str | None = None,
        record: str | None = None,
        limit: int = 1000,
        offset: int = 0,
        sort_by: str = "record",
        sort_order: str = "asc",
    ) -> dict[str, Any]:
        self.load_artifacts()

        if model not in MODEL_PRED_KEY_MAP:
            raise ModelNotFoundError(model, list(MODEL_PRED_KEY_MAP.keys()))

        p = self.phase2_predictions
        y_test = p["y_test"].astype(str)
        rec_test = p["record_test"].astype(str)
        beat_idx = p["beat_number_test"]
        pred = p[MODEL_PRED_KEY_MAP[model]].astype(str)

        mask = np.ones(len(y_test), dtype=bool)

        if true_class and true_class.upper() != "ALL":
            tc = true_class.upper()
            if tc not in CANONICAL_LABELS:
                raise InvalidFilterError(
                    f"Invalid true_class filter '{true_class}'. Must be one of {CANONICAL_LABELS} or 'All'"
                )
            mask &= (y_test == tc)

        if record and record.upper() != "ALL":
            rec_str = str(record)
            if rec_str not in self.ds2_unique_records:
                raise InvalidFilterError(
                    f"Record '{record}' not found in DS2 test set. Available records: {self.ds2_unique_records}"
                )
            mask &= (rec_test == rec_str)

        matching_indices = np.where(mask)[0]
        total_matching = int(len(matching_indices))

        if total_matching > 0:
            matching_correct = int(np.sum(y_test[matching_indices] == pred[matching_indices]))
            matching_accuracy = float(matching_correct / total_matching)
            matching_accuracy_pct = round(matching_accuracy * 100.0, 2)
        else:
            matching_correct = 0
            matching_accuracy = 0.0
            matching_accuracy_pct = 0.0

        # Sort matching indices
        if total_matching > 0 and sort_by in ("record", "beat_index", "correct"):
            reverse = (sort_order.lower() == "desc")
            if sort_by == "correct":
                is_correct = (y_test[matching_indices] == pred[matching_indices])
                sorted_order = np.argsort(is_correct.astype(int), kind="stable")
                if reverse:
                    sorted_order = sorted_order[::-1]
                matching_indices = matching_indices[sorted_order]
            elif sort_by == "beat_index":
                beats = beat_idx[matching_indices]
                sorted_order = np.argsort(beats, kind="stable")
                if reverse:
                    sorted_order = sorted_order[::-1]
                matching_indices = matching_indices[sorted_order]
            elif sort_by == "record":
                recs = rec_test[matching_indices].astype(int)
                sorted_order = np.argsort(recs, kind="stable")
                if reverse:
                    sorted_order = sorted_order[::-1]
                matching_indices = matching_indices[sorted_order]

        limit = max(1, min(limit, 100000))
        offset = max(0, offset)

        paginated_indices = matching_indices[offset : offset + limit]

        rows = [
            {
                "record": str(rec_test[i]),
                "beat_index": int(beat_idx[i]),
                "true_class": str(y_test[i]),
                "predicted_class": str(pred[i]),
                "correct": bool(y_test[i] == pred[i]),
            }
            for i in paginated_indices
        ]

        return {
            "total_matching": total_matching,
            "total_test_beats": len(y_test),
            "matching_accuracy": matching_accuracy,
            "matching_accuracy_pct": matching_accuracy_pct,
            "matching_correct_count": matching_correct,
            "sort_by": sort_by,
            "sort_order": sort_order,
            "model": model,
            "limit": limit,
            "offset": offset,
            "available_records": self.ds2_unique_records,
            "available_classes": CANONICAL_LABELS,
            "rows": rows,
        }

    def stream_predictions_csv(
        self,
        model: str = "Random Forest",
        true_class: str | None = None,
        record: str | None = None,
        sort_by: str = "record",
        sort_order: str = "asc",
    ):
        pred_data = self.get_predictions(
            model=model,
            true_class=true_class,
            record=record,
            limit=100000,
            offset=0,
            sort_by=sort_by,
            sort_order=sort_order,
        )
        yield "record,beat_index,true_class,predicted_class,correct\n"
        for row in pred_data["rows"]:
            yield f"{row['record']},{row['beat_index']},{row['true_class']},{row['predicted_class']},{1 if row['correct'] else 0}\n"


artifact_store = ArtifactStore()
