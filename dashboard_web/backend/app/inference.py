import json
from pathlib import Path
from typing import Any, Literal
import joblib
import numpy as np
import torch
import torch.nn as nn

from .config import settings
from .errors import AppError, InvalidFilterError

CANONICAL_LABELS = ["N", "S", "V", "F", "Q"]
REF_STATS_FILE = Path(__file__).resolve().parents[1] / "reference_stats.json"


class ECGNet(nn.Module):
    """1D-CNN architecture used in Phase 2 and Phase 4 experiments."""

    def __init__(self, num_classes: int = 5):
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv1d(1, 32, 9, padding=4),
            nn.BatchNorm1d(32),
            nn.ReLU(),
            nn.MaxPool1d(2),
            nn.Conv1d(32, 64, 7, padding=3),
            nn.BatchNorm1d(64),
            nn.ReLU(),
            nn.MaxPool1d(2),
            nn.Conv1d(64, 128, 5, padding=2),
            nn.BatchNorm1d(128),
            nn.ReLU(),
            nn.AdaptiveAvgPool1d(1),
        )
        self.head = nn.Sequential(
            nn.Flatten(),
            nn.Dropout(0.35),
            nn.Linear(128, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.head(self.features(x))


def safe_zscore(window: np.ndarray) -> np.ndarray:
    """Per-window normalization matching pipeline.py."""
    window = np.asarray(window, dtype=np.float32)
    return (window - window.mean()) / (window.std() + 1e-8)


def subsample_30(window: np.ndarray) -> list[float]:
    """30 evenly spaced waveform samples matching pipeline._engineered_features."""
    points = np.linspace(0, len(window) - 1, 30).round().astype(int)
    return window[points].tolist()


def compute_normalized_entropy(probabilities: np.ndarray) -> float:
    """Compute normalized Shannon entropy in [0, 1].

    H = -sum(p * ln(p)) / ln(5)
    """
    p = np.clip(probabilities, 1e-12, 1.0)
    h = -float(np.sum(p * np.log(p))) / float(np.log(5.0))
    return float(np.clip(h, 0.0, 1.0))


class InferenceService:
    """Loads and serves ML checkpoints for single-beat and sequence inference."""

    def __init__(self):
        self._is_loaded = False
        self.phase2_rf = None
        self.phase2_cnn = None
        self.phase4_rf = None
        self.phase4_cnn = None

        self.reference_stats: dict[str, Any] = {}
        self.temperature_rf: float = 1.0
        self.temperature_cnn: float = 1.0

    def load_models(self):
        """Preload all model checkpoints and reference statistics onto CPU."""
        if self._is_loaded:
            return

        # 1. Load Reference Stats
        if REF_STATS_FILE.is_file():
            self.reference_stats = json.loads(REF_STATS_FILE.read_text(encoding="utf-8"))
            cal = self.reference_stats.get("calibration", {})
            self.temperature_rf = float(cal.get("temperature_rf", 1.0))
            self.temperature_cnn = float(cal.get("temperature_cnn", 1.0))

        # 2. Phase 2 Random Forest
        rf_path = settings.phase2_dir / "random_forest.joblib"
        if not rf_path.is_file():
            raise AppError("CHECKPOINT_NOT_FOUND", f"Phase 2 RF checkpoint missing at {rf_path}", 503)
        self.phase2_rf = joblib.load(rf_path)

        # 3. Phase 2 1D-CNN
        cnn_path = settings.phase2_dir / "cnn.pt"
        if not cnn_path.is_file():
            raise AppError("CHECKPOINT_NOT_FOUND", f"Phase 2 CNN checkpoint missing at {cnn_path}", 503)
        ckpt2 = torch.load(cnn_path, map_location="cpu", weights_only=True)
        self.phase2_cnn = ECGNet(num_classes=5)
        self.phase2_cnn.load_state_dict(ckpt2["state_dict"])
        self.phase2_cnn.eval()

        # 4. Phase 4 Random Forest (optional/causal)
        rf4_path = settings.phase4_dir / "random_forest.joblib"
        if rf4_path.is_file():
            self.phase4_rf = joblib.load(rf4_path)

        # 5. Phase 4 1D-CNN (optional/causal)
        cnn4_path = settings.phase4_dir / "cnn.pt"
        if cnn4_path.is_file():
            ckpt4 = torch.load(cnn4_path, map_location="cpu", weights_only=True)
            self.phase4_cnn = ECGNet(num_classes=5)
            self.phase4_cnn.load_state_dict(ckpt4["state_dict"])
            self.phase4_cnn.eval()

        self._is_loaded = True

    def validate_inputs(
        self,
        waveform: list[float],
        rr_prev: float,
        rr_next: float | None,
        rr_local: float,
        experiment: Literal["phase2_offline", "phase4_causal"] = "phase2_offline",
    ) -> np.ndarray:
        """Validate input arrays and timing values, returning normalized float32 waveform."""
        if not waveform:
            raise InvalidFilterError("Waveform input is empty. Please enter or paste 200 ECG sample values.")

        if len(waveform) != 200:
            raise InvalidFilterError(
                f"Invalid waveform length: got {len(waveform)} samples, exactly 200 required "
                f"(Phase 2: R-90..R+109; Phase 4: R-199..R)."
            )

        wave_arr = np.asarray(waveform, dtype=np.float32)
        if not np.isfinite(wave_arr).all():
            raise InvalidFilterError("Waveform contains NaN, Inf, or invalid non-numeric values.")

        if rr_prev <= 0:
            raise InvalidFilterError(f"Previous RR interval (rr_prev) must be positive, got {rr_prev}.")

        if rr_local <= 0:
            raise InvalidFilterError(f"Local RR interval (rr_local) must be positive, got {rr_local}.")

        if experiment == "phase2_offline":
            if rr_next is None or rr_next <= 0:
                raise InvalidFilterError(
                    "Phase 2 (offline/delayed) requires a positive next RR interval (rr_next). "
                    "Switch to Phase 4 (causal) if future RR is unavailable."
                )

        return safe_zscore(wave_arr)

    def predict_beat(
        self,
        waveform: list[float],
        rr_prev: float,
        rr_next: float | None = None,
        rr_local: float | None = None,
        model_name: Literal["Random Forest", "1D-CNN"] = "Random Forest",
        experiment: Literal["phase2_offline", "phase4_causal"] = "phase2_offline",
    ) -> dict[str, Any]:
        """Run classification on a single validated heartbeat window."""
        self.load_models()

        # Compute default rr_local if not provided
        if rr_local is None or rr_local <= 0:
            if rr_next is not None and rr_next > 0:
                rr_local = float((rr_prev + rr_next) / 2.0)
            else:
                rr_local = float(rr_prev)

        wave_z = self.validate_inputs(waveform, rr_prev, rr_next, rr_local, experiment)

        if experiment == "phase2_offline":
            assert rr_next is not None
            if model_name == "Random Forest":
                features = np.asarray(
                    [
                        rr_prev,
                        rr_next,
                        rr_prev / max(rr_local, 1e-8),
                        rr_next / max(rr_local, 1e-8),
                        *subsample_30(wave_z),
                    ],
                    dtype=np.float32,
                ).reshape(1, -1)

                raw_proba = self.phase2_rf.predict_proba(features)[0]
                rf_classes = list(self.phase2_rf.classes_)
                # Map raw RF class probabilities from ['F','N','Q','S','V'] to ['N','S','V','F','Q']
                p_canonical = np.asarray([raw_proba[rf_classes.index(c)] for c in CANONICAL_LABELS], dtype=np.float64)

                # Temperature scaling on pseudo-logits
                t = max(self.temperature_rf, 1e-4)
                if abs(t - 1.0) > 1e-6:
                    pseudo_logits = np.log(np.clip(p_canonical, 1e-12, 1.0)) / t
                    exp_logits = np.exp(pseudo_logits - np.max(pseudo_logits))
                    calibrated_p = exp_logits / np.sum(exp_logits)
                else:
                    calibrated_p = p_canonical

            else:  # 1D-CNN
                tensor_in = torch.from_numpy(wave_z).unsqueeze(0).unsqueeze(0)  # (1, 1, 200)
                with torch.no_grad():
                    logits = self.phase2_cnn(tensor_in)[0].numpy()

                t = max(self.temperature_cnn, 1e-4)
                scaled_logits = logits / t
                exp_logits = np.exp(scaled_logits - np.max(scaled_logits))
                calibrated_p = (exp_logits / np.sum(exp_logits)).astype(np.float64)

        else:  # phase4_causal
            if self.phase4_rf is None or self.phase4_cnn is None:
                raise AppError("PHASE4_MODELS_UNAVAILABLE", "Phase 4 causal checkpoints are not loaded.", 503)

            if model_name == "Random Forest":
                features = np.asarray(
                    [
                        rr_prev,
                        rr_local,
                        rr_prev / max(rr_local, 1e-8),
                        *subsample_30(wave_z),
                    ],
                    dtype=np.float32,
                ).reshape(1, -1)

                raw_proba = self.phase4_rf.predict_proba(features)[0]
                rf_classes = list(self.phase4_rf.classes_)
                p_canonical = np.asarray([raw_proba[rf_classes.index(c)] for c in CANONICAL_LABELS], dtype=np.float64)
                calibrated_p = p_canonical

            else:  # 1D-CNN
                tensor_in = torch.from_numpy(wave_z).unsqueeze(0).unsqueeze(0)
                with torch.no_grad():
                    logits = self.phase4_cnn(tensor_in)[0].numpy()
                exp_logits = np.exp(logits - np.max(logits))
                calibrated_p = (exp_logits / np.sum(exp_logits)).astype(np.float64)

        predicted_idx = int(np.argmax(calibrated_p))
        predicted_class = CANONICAL_LABELS[predicted_idx]
        entropy = compute_normalized_entropy(calibrated_p)

        probabilities_dict = {
            c: float(calibrated_p[i]) for i, c in enumerate(CANONICAL_LABELS)
        }

        return {
            "model_name": model_name,
            "experiment": experiment,
            "predicted_class": predicted_class,
            "probabilities": probabilities_dict,
            "normalized_entropy": entropy,
            "normalized_waveform": wave_z.tolist(),
        }


inference_service = InferenceService()
