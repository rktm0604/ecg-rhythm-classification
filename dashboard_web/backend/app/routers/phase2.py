from typing import Optional
from fastapi import APIRouter, Query
from ..artifacts import artifact_store
from ..schemas import (
    Phase2SummaryResponse,
    ModelComparisonListResponse,
    ModelDetailResponse,
    PredictionsResponse,
)

router = APIRouter(prefix="/api/phase2", tags=["phase2"])


@router.get("/summary", response_model=Phase2SummaryResponse)
def get_phase2_summary():
    """Returns Phase 2 dataset split counts, RF/CNN summary metrics, class distributions, and minority warnings."""
    return artifact_store.get_phase2_summary()


@router.get("/models", response_model=ModelComparisonListResponse)
def get_model_comparison_list():
    """Returns dual-split comparison table of DS1 validation vs DS2 final test across all 4 models."""
    return artifact_store.get_model_comparison_list()


@router.get("/models/{model_name}", response_model=ModelDetailResponse)
def get_model_detail(model_name: str):
    """Returns per-class precision, recall, F1, support, and confusion matrix for a specific model."""
    return artifact_store.get_model_detail(model_name)


@router.get("/predictions", response_model=PredictionsResponse)
def get_predictions(
    model: str = Query("Random Forest", description="Model name (Random Forest, 1D-CNN, etc.)"),
    true_class: Optional[str] = Query(None, description="Filter by true class ('All', 'N', 'S', 'V', 'F', 'Q')"),
    record: Optional[str] = Query(None, description="Filter by DS2 record ID (e.g. '100', '213')"),
    limit: int = Query(1000, ge=1, le=1000, description="Max rows to return (capped at 1,000)"),
    offset: int = Query(0, ge=0, description="Offset for pagination"),
):
    """Filters saved Phase 2 DS2 test predictions by model, true class, and record ID."""
    return artifact_store.get_predictions(
        model=model,
        true_class=true_class,
        record=record,
        limit=limit,
        offset=offset,
    )
