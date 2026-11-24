import json
from pathlib import Path
from fastapi import APIRouter
from ..schemas import SamplesResponse, SampleBeat

router = APIRouter(prefix="/api/samples", tags=["samples"])

SAMPLES_FILE = Path(__file__).resolve().parents[2] / "sample_beats.json"


@router.get("", response_model=SamplesResponse)
def get_samples():
    """Returns verified sample beats (Normal and Abnormal) with 200-sample normalized waveforms."""
    if not SAMPLES_FILE.is_file():
        return {"samples": []}
    
    samples_data = json.loads(SAMPLES_FILE.read_text(encoding="utf-8"))
    return {"samples": [SampleBeat(**s) for s in samples_data]}
