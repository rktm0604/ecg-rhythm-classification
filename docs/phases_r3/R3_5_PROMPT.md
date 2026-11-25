# PHASE R3-5 SPECIFICATION & PROMPT
# Step 3 R-Peak Editor Overhaul & `ecgSession` State Machine (W-09, Sections 3.4 & 3.5)

## 1. Objectives & Scope
Phase R3-5 replaces the legacy Step 3 SVG peak editor and scattered component state with:
1. **Typed `ecgSession` Reducer State Machine (`dashboard_web/frontend/src/state/ecgSession.ts`)**:
   - States: `'idle' | 'fileSelected' | 'decoding' | 'decoded' | 'reviewing' | 'analysing' | 'results' | 'error'`.
   - Undo/Redo peak history stacks (`pastPeaks`, `futurePeaks`, `peaks`, `originalPeaks`, `editsCount`).
   - Stale results tracking: `resultsStale: boolean` set to `true` whenever peaks are edited after an analysis has completed, displaying a persistent `"Peaks changed. Re-run the analysis"` banner with a `Re-run analysis` button.
   - Replacing or removing the file clears all downstream state (`decodeData`, `analyzeData`, `peaks`, `recommendation`, `resultsStale`).
   - Focus management & `aria-live="polite"` step announcements on step transitions.
   - Per-step `document.title` updates.
   - URL hash synchronization (`#upload/step-1`..`#upload/step-5`) without storing file data; if reloaded on `#upload/step-2..5` with no in-memory file, returns to Step 1 with `"Your file is not stored, so please add it again."`.
2. **Backend Custom Peaks & Stage Log Support (`dashboard_web/backend/app/routers/ecg.py`, `schemas.py`)**:
   - Add optional `custom_peaks: Optional[str] = Form(None)` (JSON list of integer sample indices) to `POST /api/ecg/analyze`.
   - When `custom_peaks` is provided, sort/deduplicate/validate indices within `[0, total_samples - 1]` and run multi-beat extraction, inference, risk scoring, and recommendation evaluation on those exact peaks.
   - Return `stage_log: list[str]` in `EcgAnalyzeResponse`.
3. **Step 3 Overhaul (`UploadEcgView.tsx`)**:
   - Render `EcgViewer` in `mode="edit"` (canvas + fixed 5px screen-radius SVG overlay, zoom/pan/fit, add peak `A`, remove `Delete`, undo/redo/reset, keyboard arrow navigation, and accessible peaks table — fixing W-09).
   - Compute and render **Suspicious-Interval Chips**:
     - `RR < 0.5 * medianRR`: `"possible extra peak"`
     - `RR > 1.8 * medianRR`: `"possible missed peak"`
     - Clicking a chip selects the associated peak and jumps to it in `EcgViewer`.
   - Stat strip showing: `Peaks`, `Mean Heart Rate (BPM)`, `Edits Made`.
   - Primary action `"Analyse beats"` re-runs `/api/ecg/analyze` with `custom_peaks`, shows a live progress panel driven by `stage_log`, and clears `resultsStale`.
   - Results banner in Step 4 shows `"Based on N peaks (M edited)"`.

---

## 2. Verification Commands
- `python3 -m pytest dashboard_web/backend/tests/test_ecg_pipeline.py -v`
- `npm --prefix dashboard_web/frontend test`
- `npm --prefix dashboard_web/frontend run build`
- `python3 -m pytest dashboard_web/backend/tests/`
- `pytest tests/`
- `python3 scripts/verify_r2_final.py`
- `node scripts/check_contrast.mjs`
