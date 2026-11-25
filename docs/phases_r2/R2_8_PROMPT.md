# Phase R2-8 Prompt: Upload ECG (WAV) 5-Step Stepper UI

## 1. Goal & Context
Phase R2-8 implements the frontend user interface for the **Upload ECG (WAV)** pipeline.
It introduces a new view `UploadEcgView.tsx` with a 5-step guided workflow matching the cream aesthetic design tokens (`tokens.css`), responsive layout down to 360 px width, KaTeX/plain text typography (CR-04), print stylesheet integration (CR-22), and error boundary wrapping (CR-20).

### Key Workflow Steps:
1. **Step 1: Upload WAV**:
   - Drag-and-drop / file selector for `.wav` files (5–60s, $\le 10\text{ MB}$).
   - Pre-loaded sample recordings ("Sample 1: Record 100 Normal Sinus", "Sample 2: Record 200 Frequent PVCs").
   - Model selector (`Random Forest` vs `1D-CNN`) and Timeline mode (`phase2_offline` vs `phase4_causal`).
   - Client-side pre-validation and clear server error handling.
2. **Step 2: Signal Quality & Likeness Check**:
   - Visual cards for spectral energy ratio ($\ge 50\%$), zero-crossing rate ($\le 0.15$), and physiological peak spacing ($30\text{--}220\text{ bpm}$).
   - Sampling metadata (Original $f_s \rightarrow 360\text{ Hz}$, duration, channels).
   - Full resampled waveform preview.
3. **Step 3: R-Peak Inspection & Editor**:
   - Waveform canvas displaying Pan-Tompkins detected R-peaks.
   - Interactive peak manipulation (click to add/remove peaks, reset button).
   - Live peak count and heart rate indicator.
4. **Step 4: Beat Classification Tape & Rhythm Risk**:
   - Rhythm summary cards: Total beats, mean/min/max HR, pauses $> 2\text{ s}$, highest risk badge.
   - Ectopic burden breakdown cards ($V, S, F, Q$ percentages).
   - Interactive beat tape (horizontal ribbon / cards) displaying per-beat AAMI class, confidence, risk score, and timing.
   - Expandable single-beat inspection with 200-sample waveform, probabilities, and QRS duration.
5. **Step 5: Recommendations & Report Export**:
   - Prominent Triage Tier card (`ROUTINE`, `ELECTIVE_CLINICAL_REVIEW`, `URGENT_EVALUATION`, `EMERGENCY`).
   - Interactive Patient Symptom Checklist (chest pain, syncope, severe dyspnea, palpitations) with real-time escalation via `POST /api/ecg/recommendations`.
   - Explanatory clinical rationale and technical model blind spot notices.
   - Persistent academic research prototype disclaimer.
   - "Print / Export PDF Report" button and "Download JSON" button.

---

## 2. Technical Specifications

### A. Navigation & Routing (`types.ts`, `Sidebar.tsx`, `App.tsx`)
- Add `'upload'` to `ViewKey` in `types.ts`.
- Label: `"Upload ECG (WAV)"`, badge: `"NEW"`, description: `"5-step pipeline: intake, spectral gate, R-peak editor, rhythm risk, and clinical guidance"`.
- Sidebar icon: `UploadCloud` (from `lucide-react`).
- Render `UploadEcgView` inside `ErrorBoundary` in `App.tsx`.

### B. View Components & Styles
- `dashboard_web/frontend/src/views/UploadEcgView.tsx`
- `dashboard_web/frontend/src/views/UploadEcgView.css`
- Design tokens adherence: `--color-primary`, `--color-surface`, `--color-background`, `--color-border`, `--color-text-main`, `--color-text-muted`, `--color-risk-low`, `--color-risk-moderate`, `--color-risk-high`.
- Responsive grid, no horizontal scroll clipping at 360 px width.
- KaTeX/plain-text typography (zero raw LaTeX symbols `$`, `\\`).

### C. Testing Suite (`dashboard_web/frontend/src/views/UploadEcgView.test.tsx`)
- Verify rendering of step 1 intake card and controls.
- Verify file drop and error handling.
- Verify step navigation and transition through all 5 steps.
- Verify symptom checkbox escalation triggers `POST /api/ecg/recommendations` and updates triage tier.
- Verify print button triggers `window.print()`.

---

## 3. Acceptance Criteria
1. `UploadEcgView` fully operational and linked to sidebar navigation.
2. 5-step stepper renders cleanly and responds to user interactions.
3. Interactive symptom checklist dynamically updates triage tier.
4. All unit and integration tests pass green (ML 29/29, Backend 91/91, Vitest suites).
5. Frontend production build compiles without errors or warnings.
