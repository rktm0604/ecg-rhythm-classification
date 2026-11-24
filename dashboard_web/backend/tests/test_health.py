from fastapi.testclient import TestClient
from dashboard_web.backend.app.main import app

client = TestClient(app)


def test_health_check():
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["service"] == "ecg-rhythm-dashboard-backend"
    assert data["version"] == "1.0.0"
    assert data["phase2_artifacts_present"] is True
    assert data["phase4_artifacts_present"] is True
