import io
import wave
from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
import numpy as np

import pipeline
from ..schemas import WavDecodeResponse
from ..wav_processor import validate_and_decode_wav

router = APIRouter(prefix="/api/wav", tags=["wav"])

DEMO_RECORDS = {
    "normal_100": {
        "id": "normal_100",
        "record": "100",
        "label": "Demo: MIT-BIH Record 100 (10s excerpt)",
        "description": "10-second single-lead excerpt from MIT-BIH Record 100.",
    },
    "arrhythmia_200": {
        "id": "arrhythmia_200",
        "record": "200",
        "label": "Demo: MIT-BIH Record 200 (10s excerpt)",
        "description": "10-second single-lead excerpt from MIT-BIH Record 200.",
    },
    "tricky_213": {
        "id": "tricky_213",
        "record": "213",
        "label": "Demo: MIT-BIH Record 213 (10s excerpt)",
        "description": "10-second single-lead excerpt from MIT-BIH Record 213.",
    },
}


@router.post("/decode", response_model=WavDecodeResponse)
async def decode_wav(
    file: UploadFile = File(...),
    channel: int = Form(0),
    invert_polarity: bool = Form(False),
    fs_override: Optional[int] = Form(None),
):
    """Stateless endpoint to decode, validate duration (5-60s), resample to 360 Hz, and evaluate ECG likeness."""
    content = await file.read()
    filename = file.filename or "uploaded.wav"
    result = validate_and_decode_wav(
        content,
        filename=filename,
        channel=channel,
        invert_polarity=invert_polarity,
        fs_override=fs_override,
    )
    return result


@router.get("/demo/list")
def list_demo_recordings():
    """Returns list of pre-configured MIT-BIH demo audio recordings for quick testing."""
    return list(DEMO_RECORDS.values())


@router.get("/demo/{demo_id}")
def get_demo_audio(demo_id: str):
    """Generates and streams in-memory 16-bit PCM WAV audio for the requested demo recording."""
    if demo_id not in DEMO_RECORDS:
        raise HTTPException(status_code=404, detail=f"Demo recording '{demo_id}' not found.")

    rec_id = DEMO_RECORDS[demo_id]["record"]
    try:
        sig, _, _ = pipeline._read_record(rec_id)
        # Take 10s slice (3600 samples at 360 Hz)
        slice_sig = sig[:3600]
        buf = io.BytesIO()
        max_val = float(np.max(np.abs(slice_sig))) if len(slice_sig) > 0 else 1.0
        scaled = (slice_sig / (max_val if max_val > 0 else 1.0) * 32767.0).astype(np.int16)
        with wave.open(buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(360)
            wf.writeframes(scaled.tobytes())

        wav_bytes = buf.getvalue()
        return Response(
            content=wav_bytes,
            media_type="audio/wav",
            headers={"Content-Disposition": f'attachment; filename="{demo_id}.wav"'},
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to generate demo WAV: {exc}")
