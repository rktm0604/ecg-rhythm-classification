from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import settings

app = FastAPI(
    title=settings.app_name,
    version=settings.version,
    description="Stateless backend API for ECG Rhythm Classification Dashboard and Heartbeat Analysis"
)

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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
