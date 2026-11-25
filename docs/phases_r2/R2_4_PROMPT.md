# Phase R2-4 Prompt: Check a Heartbeat UI & Usability Enhancements

## 1. Goal & Context
Phase R2-4 implements four user experience, layout, and visualizer change requests in the interactive beat analyzer view (`CheckHeartbeatView.tsx`):
- **CR-02 (Deterministic Preset Sample Beats)**:
  - Generate presets deterministically from saved test artifacts (`predictions.npz`) and MIT-BIH dataset records.
  - Deterministic rule: For each true AAMI class (N, S, V, F, Q):
    1. First row (sorted lexicographically by record string, then beat number ascending) correctly predicted by the selected model (`y_test == pred`).
    2. First row (sorted similarly) mispredicted by the selected model (`y_test != pred`), if one exists.
  - Chip label format: `"true {true_class} - record {record} - beat {beat_number} - model predicted {pred_class}"`.
  - Backend endpoint `/api/samples?model={model_name}` returns presets tailored to the active model (supporting both Random Forest and 1D-CNN).
  - Validation: No duplicate chips, all five classes present for the selected model, selection is 100% reproducible.
- **CR-03 (RR Interval Input Responsiveness & No Overflow)**:
  - Responsive CSS grid for the RR interval input card (`min-width: 0`).
  - 3 columns above 480 px viewport width; 1 column at or below 480 px.
  - Verified with zero horizontal overflow at 360 px width.
- **CR-18 (Waveform Visualizer Grid, Ticks, and Millisecond Time Axis)**:
  - Add subtle background grid lines across voltage (amplitude) and time.
  - Add 20-sample tick marks along the time axis.
  - Add secondary time axis in milliseconds relative to R-peak:
    - Phase 2 Offline ($r = 90$): $t = (i - 90) / 360 \times 1000\text{ ms}$ (spans $-250.0\text{ ms}$ to $+302.8\text{ ms}$).
    - Phase 4 Causal ($r = 199$): $t = (i - 199) / 360 \times 1000\text{ ms}$ (spans $-552.8\text{ ms}$ to $0.0\text{ ms}$).
  - Shaded QRS zone dynamically aligns with `[qrs_onset_sample .. qrs_offset_sample]`.
- **CR-21 (Flexible Waveform Text Input, Live Counter, Clear & Paste)**:
  - Parse waveform text with regex delimiter `[\s,]+` supporting space, comma, tab, and newline separations.
  - Live sample counter badge: `"X / 200 samples"` with visual state (green when $X=200$, amber otherwise).
  - "Paste from Clipboard" button (`navigator.clipboard.readText()`) with clipboard API fallback.
  - "Clear" button to reset the textarea.
  - Contextual helper note explaining that waveforms are z-scored ($\mu=0, \sigma=1$) by the serving transform.

---

## 2. Prescriptive Technical Requirements

### A. Preset Generation Script (`scripts/generate_sample_presets.py`)
1. Create `scripts/generate_sample_presets.py`:
   - Load `artifacts/phase2_corrected/predictions.npz`.
   - Sort all 45,673 test beats by `(record_test, beat_number_test)`.
   - For models `Random Forest` and `1D-CNN`, identify:
     - First correct beat for each class N, S, V, F, Q.
     - First mispredicted beat for each class N, S, V, F, Q (if available).
   - Extract raw waveforms and RR intervals (`rr_prev`, `rr_next`, `rr_local`) via `pipeline._read_record(rec)` and `pipeline.extract_record_beats`.
   - Save to `dashboard_web/backend/sample_presets.json`.

### B. Backend API Route Update (`dashboard_web/backend/app/routers/samples.py`)
1. Update `/api/samples` to accept optional query parameter `model: str = "Random Forest"`.
2. Return preset list keyed or filtered for the requested model with schema:
   - `id`: unique string (e.g., `rf-true-N-correct-100-0`)
   - `label`: `"true N - record 100 - beat 0 - model predicted N"`
   - `record`: record ID string
   - `beat_number`: integer
   - `true_class`: AAMI class string
   - `predicted_class`: predicted AAMI class string
   - `rr_prev`: float
   - `rr_next`: float
   - `rr_local`: float
   - `waveform`: list of 200 floats

### C. Frontend RR Inputs Grid (`CheckHeartbeatView.tsx` & CSS)
1. In `CheckHeartbeatView.tsx`:
   - Wrap RR inputs in a container with class `rr-input-grid`.
   - Apply CSS rule:
     ```css
     .rr-input-grid {
       display: grid;
       grid-template-columns: repeat(3, minmax(0, 1fr));
       gap: 12px;
       min-width: 0;
     }
     @media (max-width: 480px) {
       .rr-input-grid {
         grid-template-columns: 1fr;
       }
     }
     ```
2. Verify input labels and number inputs do not overflow card boundaries.

### D. Frontend Waveform Visualizer Canvas (`WaveformVisualizer.tsx` / `CheckHeartbeatView.tsx`)
1. Render canvas with high DPI backing (`window.devicePixelRatio`).
2. Draw subtle grid:
   - Horizontal grid lines every 1.0 amplitude unit or 4 equally spaced voltage intervals.
   - Vertical grid lines and tick marks every 20 samples ($0, 20, 40, \dots, 200$).
   - Display dual labels: sample index $i$ and time $t\text{ (ms)}$ relative to R-peak.
3. Draw shaded QRS band from `onset_sample` to `offset_sample` matching reported QRS duration.

### E. Frontend Flexible Input & Tooling (`CheckHeartbeatView.tsx`)
1. Input parser function:
   ```ts
   const parseWaveformInput = (text: string): number[] => {
     return text
       .trim()
       .split(/[\s,]+/)
       .filter(Boolean)
       .map(Number)
       .filter((v) => !isNaN(v));
   };
   ```
2. Provide live sample counter: `parsedValues.length` / 200 samples.
3. Add "Paste" and "Clear" buttons adjacent to "Upload CSV".
4. Add z-score normalization explanatory note.

---

## 3. Acceptance Criteria & Verification Commands
- **CR-02**: All 5 true classes (N, S, V, F, Q) have deterministic preset chips; no duplicate chip labels; chip text matches `"true {C} - record {R} - beat {B} - model predicted {P}"`.
- **CR-03**: No horizontal clipping or overflow on screens down to 360 px width.
- **CR-18**: Waveform canvas renders 20-sample tick marks and millisecond offset axis.
- **CR-21**: Comma, space, tab, and newline inputs parse identically into 200 floats; live counter indicates length.
- Regression tests pass: `pytest tests/`, `pytest dashboard_web/backend/tests/`, `npm test -- --run`, `npm run build`.
