import json
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Query
from ..schemas import SamplesResponse, SampleBeat

router = APIRouter(prefix="/api/samples", tags=["samples"])

BACKEND_DIR = Path(__file__).resolve().parents[2]
PRESETS_FILE = BACKEND_DIR / "sample_presets.json"
SAMPLES_FILE = BACKEND_DIR / "sample_beats.json"


@router.get("", response_model=SamplesResponse)
def get_samples(model: Optional[str] = Query(None, description="Model name to filter presets (Random Forest or 1D-CNN)")):
    """Returns verified sample beats with deterministic presets per model (CR-02)."""
    if PRESETS_FILE.is_file():
        try:
            presets_data = json.loads(PRESETS_FILE.read_text(encoding="utf-8"))
            if isinstance(presets_data, dict):
                # If specific model requested and exists:
                if model and model in presets_data:
                    return {"samples": [SampleBeat(**s) for s in presets_data[model]]}
                # Default to Random Forest if available
                if "Random Forest" in presets_data:
                    return {"samples": [SampleBeat(**s) for s in presets_data["Random Forest"]]}
        except Exception:
            pass

    if not SAMPLES_FILE.is_file():
        return {"samples": []}
    
    samples_data = json.loads(SAMPLES_FILE.read_text(encoding="utf-8"))
    if isinstance(samples_data, dict) and "samples" in samples_data:
        samples_data = samples_data["samples"]
    return {"samples": [SampleBeat(**s) for s in samples_data]}
