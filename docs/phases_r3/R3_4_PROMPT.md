# PHASE R3-4 SPECIFICATION & PROMPT
# Upload ECG (WAV): Steps 1 and 2 Overhaul (W-10, W-11, Sections 3.4 & 3.5)

## 1. Objectives & Scope
Phase R3-4 overhauls Steps 1 ("Add file") and 2 ("Check signal") of the Upload ECG (WAV) pipeline, resolving findings **W-10** and **W-11** and implementing Sections 3.4 and 3.5 of the Revision 3 Master Prompt:

### 1.1 Backend Enhancements (`wav.py`, `wav_processor.py`, `schemas.py`, `ecg.py`)
1. **Non-Diagnostic Demo Labels (W-11)**:
   - Update `DEMO_RECORDS` in `dashboard_web/backend/app/routers/wav.py`:
     - `normal_100`: `"Demo: MIT-BIH Record 100 (10s excerpt)"`
     - `arrhythmia_200`: `"Demo: MIT-BIH Record 200 (10s excerpt)"`
     - `tricky_213`: `"Demo: MIT-BIH Record 213 (10s excerpt)"`
   - Remove diagnostic phrasing ("Normal Sinus Rhythm", "High-Rate Mixed Rhythm", "Ventricular Ectopy") from demo labels.
2. **Channel, Polarity, and Sample-Rate Override Controls (W-10)**:
   - Update `validate_and_decode_wav(...)` in `wav_processor.py` to accept:
     - `channel: int = 0` (validated `0 <= channel < channels`)
     - `invert_polarity: bool = False` (multiplies signal by `-1.0` before resampling/gate)
     - `fs_override: Optional[int] = None` (overrides header sample rate if provided and within `100..48000` Hz)
   - Extract and return `bit_depth` (from `sf.info`), `flatline_fraction`, `clipping_fraction`, `polarity_inverted`, and `suggested_invert_polarity` (when negative extremum exceeds `1.3 * positive extremum`).
   - Expose optional `channel`, `invert_polarity`, `fs_override` Form fields on `POST /api/wav/decode` and `POST /api/ecg/analyze`.
   - Preserve HTTP 422 `SIGNAL_NOT_ECG` when `ecg_likeness["passed"]` is False (keeping Drill 4 & existing tests passing), while including full `ecg_likeness` metrics in `details`.

### 1.2 Frontend Overhaul (`UploadEcgView.tsx`, `wavParser.ts`)
1. **Client-Side RIFF WAV Header Parser (`dashboard_web/frontend/src/utils/wavParser.ts`)**:
   - Reads the first 44+ bytes in browser memory (`ArrayBuffer` / `DataView`).
   - Extracts `sampleRate`, `channels`, `bitDepth`, `durationSec`, `audioFormat`, and validates type, size (<= 10 MB), PCM format, and duration (5–60s) **before any upload**.
2. **Page Frame & Layout (Section 3.4)**:
   - Replace custom stepper with shared `Stepper` component ("Add file", "Check signal", "Review R-peaks", "Results", "Next steps").
   - Two-column desktop layout (`>= 1024px`): main step area + sticky 320px **Session Summary Rail** (collapsible bar `< 1024px`).
   - Privacy notice visible: `"Processed in memory. Nothing is stored."`
3. **Step 1: Add file (Section 3.5, W-11)**:
   - 5-state `DropZone` (`idle`, `drag-over`, `invalid`, `reading`, `selected`).
   - Immediate `FileChip` upon file selection: `"{name}, {size} KB, {dur} s, {fs} Hz, {mono/stereo}, {bit}-bit"` with Replace and Remove actions.
   - Replace native `<select>` elements with `RadioCardGroup`s:
     - Model choice (`Random Forest`, `1D-CNN`) displaying live macro-F1 from `/api/phase2/summary`.
     - Experiment choice (`Offline` vs `Causal`) with plain-language descriptions.
   - Collapsible `Accordion` `"What file do I need?"` explaining ECG-as-audio vs heart-sound audio with 3 examples.
   - `StepFooter` with disabled reason text (`"Add a valid WAV file to continue"`).
4. **Step 2: Check signal (Section 3.5, W-10)**:
   - Plain-language verdict banner (`InlineAlert`): `"This looks like an ECG"` or `"This does not look like an ECG: {reasons}"`.
   - Gate metrics rendered as `Gauge` components with `"why this matters"` tooltips:
     - Spectral Band Energy Ratio (0.5–40 Hz, `>= 0.50`)
     - Zero-Crossing Rate (`<= 0.15`)
     - Flatline / Clipping quality check
   - File Facts table (`original_sample_rate`, `channels`, `bit_depth`, `original_duration_seconds`, `num_samples_original`, `target_sample_rate`).
   - Interactive controls:
     - Channel selector (when `channels > 1`)
     - Polarity switch (`Invert polarity`) with auto-suggestion alert if `suggested_invert_polarity` is true
     - Sample rate (`fs`) override input with explanation and warning when modified
     - Changing any control re-runs `/api/wav/decode` immediately.
   - Read-only `EcgViewer` showing the decoded 360 Hz trace with time axis (seconds), clinical grid, and zoom/pan.
   - When the ECG-likeness gate fails, Next is disabled with reason and quick demo-recording buttons are offered.

---

## 2. Verification Commands
- `python3 -m pytest dashboard_web/backend/tests/test_wav_pipeline.py dashboard_web/backend/tests/test_negative_injection.py -v`
- `npm --prefix dashboard_web/frontend test`
- `npm --prefix dashboard_web/frontend run build`
- `python3 -m pytest dashboard_web/backend/tests/`
- `pytest tests/`
- `python3 scripts/verify_r2_final.py`
- `node scripts/check_contrast.mjs`
