from fastapi import APIRouter, File, UploadFile
from ..schemas import WavDecodeResponse
from ..wav_processor import validate_and_decode_wav

router = APIRouter(prefix="/api/wav", tags=["wav"])


@router.post("/decode", response_model=WavDecodeResponse)
async def decode_wav(file: UploadFile = File(...)):
    """Stateless endpoint to decode, validate duration (5-60s), resample to 360 Hz, and evaluate ECG likeness."""
    content = await file.read()
    filename = file.filename or "uploaded.wav"
    result = validate_and_decode_wav(content, filename=filename)
    return result
