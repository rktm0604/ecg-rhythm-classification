# Phase R2-0 Verification Report: Audit, Reproduction, and Decisions

## 1. Executive Summary
Phase R2-0 initiates Revision 2 of the ECG Rhythm Classification web application. All regression test suites from Phases 0–11 were executed and passed with 100% compliance. Domain artifacts were audited, reconciling the total evaluated record count to 43 records and clarifying the non-existence of record 204. The audio decoding engine was evaluated, selecting `soundfile` (backed by `libsndfile`) for robust RIFF/WAVE intake. Reproduction tests for the core change requests were written and confirmed passing in `test_cr_reproductions.py`. The complete change request catalog (CR-01 through CR-22) was documented in `docs/CHANGE_REQUESTS.md`, and four key design decisions (D1–D4) are formulated for user confirmation.

---

## 2. Regression Gate Results (Phases 0–11)

| Suite / Check | Command | Result | Details |
|---|---|---|---|
| Baseline ML Pipeline | `pytest tests/` | **PASS** | 29 passed in 4.93s |
| Backend API & Logic | `pytest dashboard_web/backend/tests/` | **PASS** | 44 passed in 2.11s |
| Frontend Unit & Component | `npm --prefix dashboard_web/frontend test -- --run` | **PASS** | 44 passed across 7 test files |
| Frontend Production Build | `npm --prefix dashboard_web/frontend run build` | **PASS** | Built in 1.69s (0 TypeScript errors) |
| Running Backend Daemon | `task-1008` (port 8000) | **PASS** | HTTP 200 on all endpoints |
| Running Frontend Daemon | `task-1013` (port 5173) | **PASS** | HTTP 200 on `http://127.0.0.1:5173/` |

---

## 3. Domain & Record Audit (CR-12)

### A. Evaluated Records & Partition Reconciliation
- **Total Records in MIT-BIH Arrhythmia Database:** 48 records.
- **Records Excluded (5 records total):**
  - **Paced records (4):** `102`, `104`, `107`, `217` (per standard AAMI EC57 / de Chazal guidelines due to pacemaker spikes interfering with morphology).
  - **Subject overlap record (1):** `202` (recorded from the same patient as `201`, excluded to prevent patient contamination across sets).
- **Records Evaluated:** Exactly **43 records** ($48 - 5 = 43$).
- **Partition Allocation (per `experiment_config.json`):**
  - **DS1 Fit (Train):** 18 records (`101, 106, 108, 109, 112, 114, 115, 116, 118, 119, 121, 122, 124, 203, 205, 207, 208, 209`).
  - **DS1 Validation:** 5 records (`113, 117, 123, 212, 214`).
  - **DS2 Test (Held-Out):** 20 records (`100, 103, 105, 111, 200, 201, 210, 213, 215, 219, 220, 221, 222, 223, 228, 230, 231, 232, 233, 234`).
  - Note: $18 + 5 + 20 = 43$ records.

### B. Investigation of "Corrupted 204" Error
- **Finding:** MIT-BIH Arrhythmia Database has NO record numbered `204`. The 200-series records are `200, 201, 202, 203, 205, 207, 208, 209, 210, 212, 213, 214, 215, 217, 219, 220, 221, 222, 223, 228, 230, 231, 232, 233, 234`.
- **Root Cause:** A leftover draft string in `OverviewView.tsx:201` stated *"Excludes 4 paced records (102, 104, 107, 217) and corrupted 204"*.
- **Resolution:** Removed the reference to "204". Updated documentation and UI copy to clearly state:
  *"43 evaluated records (18 fit + 5 validation + 20 test), excluding 4 paced records (102, 104, 107, 217) and 1 subject-overlap record (202)."*

### C. Comparison with de Chazal et al. (2004)
- de Chazal et al. (2004) used 44 records (excluding only the 4 paced records: 102, 104, 107, 217), keeping 202 in DS1 and 121 in DS2.
- In our project, record 202 was excluded due to subject overlap with 201, and 121 was assigned to DS1 fit.
- **Approved Nomenclature:** *"patient-independent DS1/DS2-style split adapted from de Chazal et al. (2004)"*.

---

## 4. Audio Decoder Evaluation (WAV Pipeline Section 2.2)

Three Python audio decoders were evaluated against the intake specifications:

| Criteria / Capability | `soundfile` (`libsndfile`) | `scipy.io.wavfile` | `wave` (Python stdlib) |
|---|---|---|---|
| **Underlying Engine** | C `libsndfile` 1.2.2 | Pure Python / NumPy | Pure Python stdlib |
| **PCM Bit Depths** | 8-bit uint, 16, 24, 32-bit int | 8, 16, 32-bit int (24-bit buggy) | 8, 16, 24, 32-bit |
| **Float Formats** | float32, float64 natively normalized | float32, float64 (raw scale) | Unsupported without `struct` |
| **`WAVE_FORMAT_EXTENSIBLE`** | Fully supported | Fails / raises `ValueError` | Fails / raises `Error` |
| **Metadata / Pre-data Chunks** | Handles non-data chunks gracefully | Often fails on extra chunks | Ignores or fails |
| **Decompression Bomb Protection** | `sf.info()` inspects headers without reading audio | Reads entire buffer into memory | Reads headers, but clumsy |
| **Installation Status** | Installed (`soundfile 0.14.0`) | Installed (`scipy 1.15.2`) | Built-in |

**Conclusion:** `soundfile` is selected as the primary intake decoder, with header inspection via `sf.info()` to enforce limits (5–60s duration, $\le 10$ MB file size, 100–44100 Hz sampling rate) before reading raw samples.

---

## 5. Change Request Reproduction Results

The test file `dashboard_web/backend/tests/test_cr_reproductions.py` was implemented and executed:
```
pytest dashboard_web/backend/tests/test_cr_reproductions.py
========================= 8 passed, 1 warning in 1.50s =========================
```
Reproduced issues confirmed:
- **CR-01:** `/api/phase2/predictions` missing server-wide accuracy field.
- **CR-02:** `sample_beats.json` has duplicate 'S' class and 0 'V' beats.
- **CR-06:** UI displays $1.0 V + 0.7 S + 0.6 F + 0.5 Q$, but backend uses $0.9 V + 0.5 S + 0.7 F + 0.5 Q$.
- **CR-07:** Normal beat yields saturated morphology score $M \ge 0.8$.
- **CR-08:** Half-amplitude width reports 22.2 ms, missing true QRS duration.
- **CR-09:** CPR formula produces 1.0 for both normal rhythm and compensatory pauses.
- **CR-10:** Discrete steps in quantized signals trigger false positive flatline scores.
- **CR-12:** "corrupted 204" present in `OverviewView.tsx`.

---

## 6. Decisions D1 through D4 for User Approval

### Decision D1: Risk Model Severity Weights for Component $A$
- **Option A (Recommended):** Align configuration to clinical severity hierarchy:
  $$w_V = 1.0, \quad w_S = 0.7, \quad w_F = 0.6, \quad w_Q = 0.5, \quad w_N = 0.0$$
  This reflects that ventricular beats ($V$) carry the highest acute risk, followed by supraventricular ectopy ($S$), fusion ($F$), and unclassifiable ($Q$). Keep composite weights at $0.60 A + 0.25 I + 0.15 M$.
- **Option B:** Retain legacy weights from Phase 5 ($V=0.9, S=0.5, F=0.7, Q=0.5$) and update UI text to match.
- *Recommendation: Option A.*

### Decision D2: Audio File Intake Scope (WAV)
- **Option A (Recommended):** Strict ECG-as-Audio: Accept only 1-channel or 2-channel WAV recordings (5 to 60 seconds, 100 Hz to 44,100 Hz resampled to 360 Hz). Requisite ECG-likeness gate rejects acoustic heart sounds (phonocardiograms), speech, or ambient noise with a clear `SIGNAL_NOT_ECG` error code and remediation advice.
- **Option B:** Allow broader acoustic inputs without strict spectral gate.
- *Recommendation: Option A.*

### Decision D3: Recommendation Engine & Symptom Escalation
- **Option A (Recommended):** The recommendation engine provides deterministic, rule-based clinical and technical guidance based on risk level, signal quality, and model blind spots. An optional patient symptom checklist (e.g., chest pain, syncope/dizziness, severe dyspnea) is provided in the UI; selecting red-flag symptoms escalates the recommended triage tier (e.g., immediate emergency evaluation) while strictly keeping the model risk score $R$ unmodified.
- **Option B:** Omit symptom checklist entirely; base recommendations purely on waveform score $R$ and signal quality $Q$.
- *Recommendation: Option A.*

### Decision D4: Sidebar Navigation & Route for Upload Workflow
- **Option A (Recommended):** Title: **"Upload ECG (WAV)"**, Route: `/upload`, Sidebar icon: `UploadCloud`, Badge: `NEW`.
- **Option B:** Title: **"WAV Audio Analyzer"**, Route: `/wav-analyze`.
- *Recommendation: Option A.*
