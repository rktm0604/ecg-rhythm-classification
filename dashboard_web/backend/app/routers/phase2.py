from typing import Optional
from fastapi import APIRouter, Query
from ..artifacts import artifact_store
from ..schemas import (
    Phase2SummaryResponse,
    ModelComparisonListResponse,
    ModelDetailResponse,
    PredictionsResponse,
)

from fastapi.responses import StreamingResponse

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
    sort_by: str = Query("record", description="Sort by field: 'record', 'beat_index', or 'correct'"),
    sort_order: str = Query("asc", description="Sort order: 'asc' or 'desc'"),
):
    """Filters saved Phase 2 DS2 test predictions by model, true class, and record ID with server-side accuracy."""
    return artifact_store.get_predictions(
        model=model,
        true_class=true_class,
        record=record,
        limit=limit,
        offset=offset,
        sort_by=sort_by,
        sort_order=sort_order,
    )


@router.get("/predictions/export")
def export_predictions_csv(
    model: str = Query("Random Forest", description="Model name"),
    true_class: Optional[str] = Query(None, description="Filter by true class"),
    record: Optional[str] = Query(None, description="Filter by DS2 record ID"),
    sort_by: str = Query("record", description="Sort by field"),
    sort_order: str = Query("asc", description="Sort order"),
):
    """Streams all matching predictions without display cap as a downloadable CSV file."""
    generator = artifact_store.stream_predictions_csv(
        model=model,
        true_class=true_class,
        record=record,
        sort_by=sort_by,
        sort_order=sort_order,
    )
    clean_model = model.lower().replace(" ", "_").replace("-", "_")
    filename = f"predictions_{clean_model}_{true_class or 'all'}_{record or 'all'}.csv"
    return StreamingResponse(
        generator,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
