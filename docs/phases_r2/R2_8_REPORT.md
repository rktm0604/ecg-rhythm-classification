# Phase R2-8 Report: Upload ECG (WAV) 5-Step Stepper UI

## 1. Summary of Work Performed
1. **5-Step Stepper Interface (`dashboard_web/frontend/src/views/UploadEcgView.tsx` & `.css`)**:
   - Designed and built a 5-step guided workflow matching the cream design tokens:
     - **Step 1: Upload WAV**: Drag-and-drop box, client-side 10 MB limit check, quick demo sample selectors (`Record 100`, `Record 200`, `Record 213`), inference model picker (RF vs 1D-CNN), and timeline mode selector (Phase 2 Offline vs Phase 4 Causal).
     - **Step 2: Signal Quality & Likeness**: Visual metric cards for spectral energy concentration ($\ge 50\%$), zero-crossing rate ($\le 0.15$), and physiological peak spacing ($30\text{--}220\text{ bpm}$); sampling info ($f_s \rightarrow 360\text{ Hz}$); and full resampled waveform SVG canvas.
     - **Step 3: R-Peak Review & Manual Editor**: Interactive SVG canvas displaying Pan-Tompkins detected R-peaks; interactive peak removal and "Reset to Auto-Detected" button; live heart rate calculation.
     - **Step 4: Beat Tape & Rhythm Summary**: Recording-wide summary cards (total beats, HR range, max risk severity, ectopic burden percentages); horizontal sequential beat tape with AAMI class badges, confidence, risk score, and timing; expandable single beat inspection box showing 200-sample waveform, probabilities, and QRS duration.
     - **Step 5: Clinical Guidance & Report Export**: Triage tier banner (`ROUTINE`, `ELECTIVE_CLINICAL_REVIEW`, `URGENT_EVALUATION`, `EMERGENCY`); interactive patient symptom checklist (chest pain, syncope, severe dyspnea, palpitations) with real-time escalation via `POST /api/ecg/recommendations`; clinical rationale bullets; model blindspot notices; mandatory academic disclaimer; "Print / Save PDF" (`window.print()`); and "Download JSON" export buttons.

2. **Backend Demo Streaming Endpoints (`dashboard_web/backend/app/routers/wav.py`)**:
   - `GET /api/wav/demo/list`: metadata for demo recordings.
   - `GET /api/wav/demo/{demo_id}`: streams in-memory 16-bit PCM WAV audio for instant 1-click evaluation.

3. **Navigation Integration (`Sidebar.tsx`, `App.tsx`, `types.ts`)**:
   - Added `'upload'` route key with `UploadCloud` icon, title "Upload ECG (WAV)", and "NEW" badge.
   - Wrapped `UploadEcgView` in React `ErrorBoundary`.

4. **Testing Suite (`UploadEcgView.test.tsx` & `viewsTextSanity.test.tsx`)**:
   - Dedicated 5-test suite covering intake, stepper progression, demo loading, symptom escalation, print trigger, and file size rejection.
   - Audited by DOM text linter (`viewsTextSanity.test.tsx`) confirming zero raw LaTeX delimiters, zero formatting artifacts, and strict non-diagnostic wording.

---

## 2. Verification Commands & Outputs

### A. Vitest Frontend Suite
Command: `npm --prefix dashboard_web/frontend test -- --run`
Output:
```text
Test Files  10 passed (10)
     Tests  64 passed (64)
  Duration  3.51s
```

---

## 3. Acceptance Criteria Checklist
| Criterion | Status | Notes |
| :--- | :--- | :--- |
| `UploadEcgView.tsx` & `.css` built | PASS | Full 5-step guided stepper |
| Design tokens & responsive styling | PASS | Cream palette, zero clipping at 360 px width |
| Step 1 Drag-and-drop & Demo buttons | PASS | Demo samples load instantly |
| Step 2 Signal Quality verification | PASS | Spectral energy ratio, ZCR, and peak count badges |
| Step 3 R-Peak review & editor | PASS | Interactive SVG peak markers and reset |
| Step 4 Sequential beat tape | PASS | Rhythm metrics, burden cards, expandable beat details |
| Step 5 Recommendations & Symptom escalation | PASS | Dynamic triage escalation and report export |
| DOM text sanity & KaTeX/plain text | PASS | Verified in `viewsTextSanity.test.tsx` |
| Full regression gate passes green | PASS | Verified in Step 5 |
