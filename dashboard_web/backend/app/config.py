from pathlib import Path
from pydantic import BaseModel


class Settings(BaseModel):
    app_name: str = "ECG Rhythm Classification Backend"
    version: str = "1.0.0"
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "*"
    ]
    
    # Paths relative to repo root
    # config.py is at: repo_root/dashboard_web/backend/app/config.py -> parents[3] is repo_root
    repo_root: Path = Path(__file__).resolve().parents[3]
    artifacts_dir: Path = Path(__file__).resolve().parents[3] / "artifacts"
    phase2_dir: Path = Path(__file__).resolve().parents[3] / "artifacts" / "phase2_corrected"
    phase4_dir: Path = Path(__file__).resolve().parents[3] / "artifacts" / "phase4_causal"

    @property
    def phase2_artifacts_present(self) -> bool:
        required = [
            self.phase2_dir / "results.json",
            self.phase2_dir / "experiment_config.json",
            self.phase2_dir / "predictions.npz",
        ]
        return all(p.is_file() for p in required)

    @property
    def phase4_artifacts_present(self) -> bool:
        required = [
            self.phase4_dir / "results.json",
            self.phase4_dir / "comparison.json",
        ]
        return all(p.is_file() for p in required)


settings = Settings()
