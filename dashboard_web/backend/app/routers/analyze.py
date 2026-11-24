from typing import Literal, Optional
from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..inference import inference_service

router = APIRouter(prefix="/api/analyze", tags=["analyze"])


class AnalyzeRequest(BaseModel):
    model: Literal["Random Forest", "1D-CNN"] = Field("Random Forest", description="Model architecture")
    experiment: Literal["phase2_offline", "phase4_causal"] = Field(
        "phase2_offline", description="Prediction timeline mode"
    )
    waveform: list[float] = Field(..., description="ECG waveform window of 200 samples")
    rr_prev: float = Field(..., description="Preceding RR interval in samples (> 0)")
    rr_next: Optional[float] = Field(None, description="Following RR interval in samples (> 0 for Phase 2)")
    rr_local: Optional[float] = Field(None, description="Local average RR interval in samples")


class AnalyzeResponse(BaseModel):
    model_name: str
    experiment: str
    predicted_class: str
    probabilities: dict[str, float]
    normalized_entropy: float
    normalized_waveform: list[float]


@router.post("", response_model=AnalyzeResponse)
def analyze_beat(req: AnalyzeRequest):
    """Predicts AAMI class and calibrated probabilities for an entered or sampled heartbeat."""
    result = inference_service.predict_beat(
        waveform=req.waveform,
        rr_prev=req.rr_prev,
        rr_next=req.rr_next,
        rr_local=req.rr_local,
        model_name=req.model,
        experiment=req.experiment,
    )
    return AnalyzeResponse(**result)
