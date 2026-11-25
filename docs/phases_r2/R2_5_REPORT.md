# Phase R2-5 Verification Report: Upload ECG (WAV) Intake, Decode, Resampling & ECG-Likeness Gate

**Phase:** R2-5 (WAV File Intake & Validation Pipeline)  
**Date:** 2026-11-25  
**Status:** PASS  
**Git Commit Target:** `r2-5: wav intake, stateless decode, 360hz resampling, and heuristic ecg-likeness gate`

---

## 1. Executive Summary

Phase R2-5 implements the stateless WAV audio intake, validation, resampling, and heuristic ECG-likeness gate for the new "Upload ECG (WAV)" pipeline:
1. **Stateless Processing**: Endpoint `/api/wav/decode` operates entirely in-memory using `io.BytesIO`, ensuring zero disk writes.
2. **Strict Size & Header Guardrails**: Enforces 10 MB maximum upload size (HTTP 413 `FILE_TOO_LARGE`) and validates WAV headers using `soundfile` (HTTP 400 `INVALID_WAV_HEADER`).
3. **Channel & Sample Rate Handling**: Supports 1 or 2 channels (channel 0 selected for single-lead analysis) and sample rates from 100 Hz to 48 kHz.
4. **Duration Boundaries**: Enforces 5.0 to 60.0 seconds inclusive (HTTP 400 `DURATION_TOO_SHORT` for $< 5.0\text{ s}$, HTTP 400 `DURATION_TOO_LONG` for $> 60.0\text{ s}$).
5. **Polyphase Resampling to 360 Hz**: Uses `scipy.signal.resample_poly` with rational approximation `fractions.Fraction(360, fs)` to match MIT-BIH native sampling frequency within 1 sample.
6. **Heuristic ECG-Likeness Gate (`SIGNAL_NOT_ECG`)**: Protects the machine learning model from accidental non-ECG audio (speech, music, noise, pure tones) via three quantitative tests:
   - Spectral band energy ratio ($[0.5, 40.0]\text{ Hz} \ge 50\%$)
   - Mean-centered zero-crossing rate ($\text{ZCR} \le 0.15$)
   - Minimum physiological peak count ($\ge 3$ peaks with distance matching $30\text{--}220\text{ bpm}$)

---

## 2. Quantitative Verification & Acceptance Criteria

### A. Positive Controls Matrix

| Test Case | Input Audio Specification | Decoded / Resampled Output | ECG Gate Result | HTTP Status |
| :--- | :--- | :--- | :--- | :--- |
| **MIT-BIH Record 100** | 10.0s, 360 Hz, mono PCM_16 | 3,600 samples, 360 Hz native | Band ratio: 0.964, ZCR: 0.058, 13 peaks | **200 OK** |
| **MIT-BIH Record 200** | 12.0s, 44.1 kHz, mono PCM_16 | 4,320 samples, resampled to 360 Hz | Band ratio: 0.990, ZCR: 0.037, 11 peaks | **200 OK** |
| **MIT-BIH Record 213** | 8.0s, 360 Hz, stereo (ch0: ECG, ch1: noise) | 2,880 samples, channel 0 selected | Band ratio: 0.991, ZCR: 0.030, 18 peaks | **200 OK** |
| **MIT-BIH Record 232** | 10.0s, 360 Hz, mono PCM_16 | 3,600 samples, 360 Hz native | Band ratio: 0.885, ZCR: 0.081, 14 peaks | **200 OK** |

### B. Negative Controls Matrix

| Test Case | Input Condition | Expected Error Code | Observed Status & Error Code | Result |
| :--- | :--- | :--- | :--- | :--- |
| **Size Exceeded** | 10.1 MB byte stream | `FILE_TOO_LARGE` | **413 `FILE_TOO_LARGE`** | **PASS** |
| **Corrupt Header** | Raw ASCII text | `INVALID_WAV_HEADER` | **400 `INVALID_WAV_HEADER`** | **PASS** |
| **Duration < 5.0s** | 3.0s ECG recording | `DURATION_TOO_SHORT` | **400 `DURATION_TOO_SHORT`** | **PASS** |
| **Duration > 60.0s** | 65.0s ECG recording | `DURATION_TOO_LONG` | **400 `DURATION_TOO_LONG`** | **PASS** |
| **1 kHz Sine Tone** | 10.0s 1 kHz sine audio | `SIGNAL_NOT_ECG` | **422 `SIGNAL_NOT_ECG`** (band ratio ~0.00) | **PASS** |
| **Gaussian Noise** | 10.0s white noise audio | `SIGNAL_NOT_ECG` | **422 `SIGNAL_NOT_ECG`** (ZCR 0.500 > 0.15) | **PASS** |
| **Digital Silence** | 10.0s flatline zeros | `SIGNAL_NOT_ECG` | **422 `SIGNAL_NOT_ECG`** (0 energy, 0 peaks) | **PASS** |

---

## 3. Regression Gate Summary

| Gate | Check | Command | Result |
| :--- | :--- | :--- | :--- |
| **ML Baseline** | Phase 0–4 frozen logic & artifacts | `pytest tests/` | **29 / 29 PASSED** |
| **Backend API** | Endpoints, routers, inference, WAV intake | `pytest dashboard_web/backend/tests/` | **74 / 74 PASSED** (10 new WAV tests) |
| **Frontend Unit** | React components, views, text sanity | `npm --prefix dashboard_web/frontend test -- --run` | **58 / 58 PASSED** (9 suites) |
| **Production Build** | TypeScript compilation & Vite bundle | `npm --prefix dashboard_web/frontend run build` | **CLEAN BUILD** (0 errors) |

---

## 4. Operational Verification

- Live testing verified via curl and Python HTTP clients on running daemons:
  - `POST http://127.0.0.1:8000/api/wav/decode` $\rightarrow$ 200 OK
  - `POST http://127.0.0.1:5173/api/wav/decode` (Vite Proxy) $\rightarrow$ 200 OK
- Memory profile: all byte buffers deallocated immediately following response generation; zero temporary files created in `/tmp` or project tree.
