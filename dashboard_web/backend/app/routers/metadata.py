import json
from pathlib import Path
from fastapi import APIRouter
from ..errors import ArtifactNotFoundError

router = APIRouter(prefix="/api", tags=["metadata"])
BACKEND_DIR = Path(__file__).resolve().parents[2]


@router.get("/class-info")
@router.get("/metadata/class-info")
def get_class_info():
    """Returns single-source AAMI class metadata derived from pipeline.py constants."""
    file_path = BACKEND_DIR / "class_info.json"
    if not file_path.exists():
        raise ArtifactNotFoundError("class_info.json", "Class info metadata not found")
    with open(file_path, "r") as f:
        return json.load(f)


@router.get("/pipeline-facts")
@router.get("/metadata/pipeline-facts")
def get_pipeline_facts():
    """Returns canonical pipeline facts, record splits, and window definitions."""
    file_path = BACKEND_DIR / "pipeline_facts.json"
    if not file_path.exists():
        raise ArtifactNotFoundError("pipeline_facts.json", "Pipeline facts metadata not found")
    with open(file_path, "r") as f:
        return json.load(f)


@router.get("/risk-config")
@router.get("/metadata/risk-config")
def get_risk_config():
    """Returns single-source risk formula weights, cutpoints, and thresholds."""
    file_path = BACKEND_DIR / "risk_config.json"
    if not file_path.exists():
        raise ArtifactNotFoundError("risk_config.json", "Risk configuration file not found")
    with open(file_path, "r") as f:
        return json.load(f)
