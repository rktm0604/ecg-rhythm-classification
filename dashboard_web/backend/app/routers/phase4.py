from fastapi import APIRouter
from ..artifacts import artifact_store
from ..schemas import Phase4ComparisonResponse

router = APIRouter(prefix="/api/phase4", tags=["phase4"])


@router.get("/comparison", response_model=Phase4ComparisonResponse)
def get_phase4_comparison():
    """Returns Phase 4 causal-at-R metrics, Phase 4 vs Phase 2 deltas, and per-class comparison."""
    return artifact_store.get_phase4_comparison()
