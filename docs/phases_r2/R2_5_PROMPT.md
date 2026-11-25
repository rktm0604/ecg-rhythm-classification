# Phase R2-5 Prompt: Upload ECG (WAV) Intake, Decode, Resampling & ECG-Likeness Gate

## 1. Goal & Context
Phase R2-5 builds the intake, decoding, resampling, and heuristic ECG-likeness validation gate for the new "Upload ECG (WAV)" pipeline.
The endpoint must be completely stateless (processing in-memory via `io.BytesIO`, never writing files to disk).

### Core Pipeline Steps:
1. **File Intake & Size Verification**:
   - HTTP POST to `/api/wav/decode` taking `file: UploadFile`.
   - Max file size: 10 MB (10,485,760 bytes). If exceeded: HTTP 413 `FILE_TOO_LARGE`.
2. **WAV Header & Decoding**:
   - Read via `soundfile.read(io.BytesIO(bytes))`.
   - If invalid header, corrupt file, or non-WAV: HTTP 400 `INVALID_WAV_HEADER`.
   - Supported sample rate range: 100 Hz to 48,000 Hz. If outside: HTTP 400 `INVALID_SAMPLE_RATE`.
   - Channels: 1 or 2. If 2 channels, take channel 0 (`data[:, 0]`) and document in metadata.
   - Duration check: 5.0 to 60.0 seconds inclusive.
     - If $< 5.0\text{ s}$: HTTP 400 `DURATION_TOO_SHORT`.
     - If $> 60.0\text{ s}$: HTTP 400 `DURATION_TOO_LONG`.
3. **Resampling to 360 Hz**:
   - Target frequency $f_s = 360\text{ Hz}$ (MIT-BIH native rate).
   - If $f_s \neq 360$: use `scipy.signal.resample_poly` with rational approximation `fractions.Fraction(360, fs).limit_denominator(1000)`.
   - Post-resampling duration matches original duration within 1 sample.
4. **Heuristic ECG-Likeness Gate (`SIGNAL_NOT_ECG`)**:
   Protects against accidental or malicious non-ECG audio (speech, music, noise, pure tones).
   - **Criterion A: Spectral Energy Ratio**:
     Compute power spectral density (PSD) or FFT power.
     $E_{\text{ecg}} = \text{Power in }[0.5, 40.0]\text{ Hz}$.
     $E_{\text{total}} = \text{Total power}$.
     Requirement: $E_{\text{ecg}} / E_{\text{total}} \ge 0.50$.
   - **Criterion B: Zero-Crossing Rate (ZCR)**:
     On mean-centered signal, $\text{ZCR} = \frac{1}{N - 1} \sum_{i=1}^{N-1} \mathbb{I}(\text{sign}(x_i) \neq \text{sign}(x_{i-1}))$.
     Requirement: $\text{ZCR} \le 0.15$.
   - **Criterion C: Minimum Peak Count & Physiological Spacing**:
     Find local maxima with prominence $\ge 0.3 \times (\max(x) - \text{median}(x))$ and minimum distance $98\text{ samples}$ (corresponding to $220\text{ bpm}$ at $360\text{ Hz}$).
     Requirement: At least 3 peaks detected, with median interval $\le 720\text{ samples}$ ($30\text{ bpm}$).
   - **Gating Decision**:
     If any criterion fails: HTTP 422 `SIGNAL_NOT_ECG` returning a human-friendly error message, list of failed checks, and numerical metrics.

---

## 2. Prescriptive Technical Requirements

### A. New Module `dashboard_web/backend/app/wav_processor.py`
Functions:
1. `validate_and_decode_wav(file_bytes: bytes, filename: str) -> dict[str, Any]`
2. `resample_to_360(signal: np.ndarray, orig_fs: int) -> tuple[np.ndarray, int]`
3. `evaluate_ecg_likeness(signal: np.ndarray, fs: float = 360.0) -> dict[str, Any]`

### B. New Router `dashboard_web/backend/app/routers/wav.py`
Route:
`POST /api/wav/decode`
- Accepts `file: UploadFile = File(...)`
- Validates size $\le 10\text{ MB}$
- Calls `validate_and_decode_wav`
- Returns response schema `WavDecodeResponse`

### C. Registration in `dashboard_web/backend/app/main.py`
Include `wav.router`.

### D. Unit & Integration Tests (`dashboard_web/backend/tests/test_wav_pipeline.py`)
Test matrix:
- **Positive controls**:
  - MIT-BIH record 100 (10s slice exported to WAV at 360 Hz) $\rightarrow$ 200 OK, `ecg_likeness.passed == True`
  - MIT-BIH record 200 (15s slice exported to WAV at 44.1 kHz) $\rightarrow$ 200 OK, resampled to 360 Hz
  - MIT-BIH record 213 (8s slice stereo WAV) $\rightarrow$ 200 OK, channel 0 selected
- **Negative controls**:
  - File $> 10\text{ MB}$ $\rightarrow$ 413 `FILE_TOO_LARGE`
  - Corrupt header / text file $\rightarrow$ 400 `INVALID_WAV_HEADER`
  - Duration 3s $\rightarrow$ 400 `DURATION_TOO_SHORT`
  - Duration 75s $\rightarrow$ 400 `DURATION_TOO_LONG`
  - 1 kHz sine wave $\rightarrow$ 422 `SIGNAL_NOT_ECG` (fails band energy ratio & peak count)
  - Pure white noise $\rightarrow$ 422 `SIGNAL_NOT_ECG` (fails ZCR & band energy ratio)
  - Flat silence $\rightarrow$ 422 `SIGNAL_NOT_ECG` (fails peak count)

---

## 3. Acceptance Criteria
- All positive controls decode and resample cleanly to 360 Hz with duration matching original within 1 sample.
- All negative controls correctly reject with exact specified HTTP status codes and error keys.
- Endpoints remain 100% stateless with zero disk footprint.
- All regression gates (`pytest tests/`, `pytest backend`, `vitest`, `vite build`) pass green.
