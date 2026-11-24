from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .errors import AppError, app_error_handler
from .artifacts import artifact_store
from .routers import phase2, phase4, samples


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Preload and validate artifacts at startup
    try:
        artifact_store.load_artifacts()
    except Exception as exc:
        print(f"Warning: Failed to load artifacts on startup: {exc}")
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
