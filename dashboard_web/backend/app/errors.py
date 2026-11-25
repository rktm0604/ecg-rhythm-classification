from typing import Any
from fastapi import Request
from fastapi.responses import JSONResponse


class AppError(Exception):
    """Base application exception with structured error payload."""

    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 400,
        details: dict[str, Any] | None = None,
    ):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}


class ArtifactNotFoundError(AppError):
    def __init__(self, message: str, details: dict[str, Any] | None = None):
        super().__init__(
            code="PHASE2_ARTIFACTS_NOT_FOUND",
            message=message,
            status_code=503,
            details=details,
        )


class Phase4ComparisonNotFoundError(AppError):
    def __init__(self, message: str, details: dict[str, Any] | None = None):
        super().__init__(
            code="PHASE4_COMPARISON_NOT_FOUND",
            message=message,
            status_code=404,
            details=details,
        )


class ModelNotFoundError(AppError):
    def __init__(self, model_name: str, available_models: list[str]):
        super().__init__(
            code="MODEL_NOT_FOUND",
            message=f"Model '{model_name}' not found. Available models: {available_models}",
            status_code=404,
            details={"requested_model": model_name, "available_models": available_models},
        )


class InvalidFilterError(AppError):
    def __init__(self, message: str, details: dict[str, Any] | None = None):
        super().__init__(
            code="INVALID_FILTER_PARAMETER",
            message=message,
            status_code=422,
            details=details,
        )


class ArtifactSchemaError(AppError):
    def __init__(self, message: str, details: dict[str, Any] | None = None):
        super().__init__(
            code="ARTIFACT_SCHEMA_ERROR",
            message=message,
            status_code=500,
            details=details,
        )


class FileTooLargeError(AppError):
    def __init__(self, message: str = "File size exceeds 10 MB maximum limit.", details: dict[str, Any] | None = None):
        super().__init__(
            code="FILE_TOO_LARGE",
            message=message,
            status_code=413,
            details=details,
        )


class InvalidWavHeaderError(AppError):
    def __init__(self, message: str = "Invalid WAV header or unsupported audio format.", details: dict[str, Any] | None = None):
        super().__init__(
            code="INVALID_WAV_HEADER",
            message=message,
            status_code=400,
            details=details,
        )


class InvalidSampleRateError(AppError):
    def __init__(self, message: str = "Sample rate outside supported range (100 Hz to 48 kHz).", details: dict[str, Any] | None = None):
        super().__init__(
            code="INVALID_SAMPLE_RATE",
            message=message,
            status_code=400,
            details=details,
        )


class DurationTooShortError(AppError):
    def __init__(self, message: str = "Audio duration shorter than minimum required 5.0 seconds.", details: dict[str, Any] | None = None):
        super().__init__(
            code="DURATION_TOO_SHORT",
            message=message,
            status_code=400,
            details=details,
        )


class DurationTooLongError(AppError):
    def __init__(self, message: str = "Audio duration exceeds maximum allowed 60.0 seconds.", details: dict[str, Any] | None = None):
        super().__init__(
            code="DURATION_TOO_LONG",
            message=message,
            status_code=400,
            details=details,
        )


class SignalNotEcgError(AppError):
    def __init__(self, message: str = "Audio does not appear to be an ECG recording.", details: dict[str, Any] | None = None):
        super().__init__(
            code="SIGNAL_NOT_ECG",
            message=message,
            status_code=422,
            details=details,
        )


def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    """Format AppError into standard JSON error response."""
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details,
            }
        },
    )
