from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .errors import AppError, app_error_handler
from .artifacts import artifact_store
from .inference import inference_service
from .routers import phase2, phase4, samples, analyze, metadata, wav, ecg


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Preload and validate artifacts and models at startup
    try:
        artifact_store.load_artifacts()
    except Exception as exc:
        print(f"Warning: Failed to load artifacts on startup: {exc}")

    try:
        inference_service.load_models()
    except Exception as exc:
        print(f"Warning: Failed to preload inference models on startup: {exc}")

    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.version,
    description="Stateless backend API for ECG Rhythm Classification Dashboard and Heartbeat Analysis",
    lifespan=lifespan,
)

# Exception handlers
app.add_exception_handler(AppError, app_error_handler)

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(phase2.router)
app.include_router(phase4.router)
app.include_router(samples.router)
app.include_router(analyze.router)
app.include_router(metadata.router)
app.include_router(wav.router)
app.include_router(ecg.router)


@app.post("/api/recommend", response_model=ecg.RecommendationResponse)
def evaluate_recommend_root(req: ecg.RecommendationRequest):
    """Direct root endpoint for recommendation engine v2 evaluation."""
    return ecg.evaluate_recommendations(req)


@app.get("/api/health")
def health_check():
    """Health check endpoint indicating service and artifact status."""
    return {
        "status": "healthy",
        "version": settings.version,
        "service": "ecg-rhythm-dashboard-backend",
        "phase2_artifacts_present": settings.phase2_artifacts_present,
        "phase4_artifacts_present": settings.phase4_artifacts_present,
    }
