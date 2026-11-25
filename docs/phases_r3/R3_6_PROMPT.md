# PHASE R3-6 SPECIFICATION & PROMPT
# Steps 4 and 5 Overhaul + Print Report Stylesheet (W-08, Sections 3.5 & 3.6)

## 1. Objectives & Scope
Phase R3-6 upgrades Steps 4 ("Results") and 5 ("Next steps") of the Upload ECG (WAV) page to use the shared component library (`MetricTile`, `LevelBadge`, `ClassChip`, `EcgViewer`, `BeatCard`, `Drawer`, `Accordion`, `InlineAlert`, `StepFooter`), fixes **W-08** (beat tape clipping/overflow), and adds the **A4 print stylesheet** (Section 3.6).

### 1.1 Step 4: Results Dashboard
1. **Verdict Card**:
   - Displays `LevelBadge` for recording level (90th percentile), one plain sentence, certainty (never `%` on C), recording quality, `"Analysed {n} of {detected} beats; {m} edge beats skipped"`, and `"Highest single beat"`.
2. **Metric Tiles (`MetricTile`) & Class Mix**:
   - Heart rate (`mean_hr_bpm`, range `min_hr_bpm`–`max_hr_bpm`).
   - Flagged beats `"k of n (pct%, 95% range lo–hi%)"` (W-06).
   - Predicted-class mix as a stacked horizontal bar with counts and `ClassChip` legend.
3. **Annotated Read-Only `EcgViewer`**:
   - Shows all analysed beats with class chips above each beat, flagged beats highlighted, synchronized with the Beat Strip and Beat Drawer.
4. **RR Tachogram**:
   - SVG plot of RR intervals (ms) vs time (s) with a ±20% band around the median RR interval, highlighting premature/irregular intervals.
5. **Beat Strip (`BeatCard`, fixes W-08)**:
   - Replaces the clipped `.beat-tape-container` with keyboard-scrollable `BeatCard`s (120 × 96 px, 60-point sparkline, `ClassChip`, level icon, time) with Left/Right scroll buttons and scroll snapping; stacks cleanly on mobile (`< 640px`).
6. **Beat Drawer (`Drawer`, W-07)**:
   - Opens on desktop (right side) or mobile (bottom sheet) when a beat is clicked, with Previous/Next beat buttons and `Esc` to close.
   - Displays 200-sample waveform with R marker & QRS band, 5-class probability bars, A/I/M components, Estimated QRS width vs DS1 median/IQR/robust z, FWHM, rhythm metrics (PI, PR, SR; Phase 4 hides PR/SR with reason), Quality Q, DS2 reliability, and `"Open this beat in Check a Heartbeat"` button.
7. **Sortable / Filterable Table View Toggle & CSV Export**:
   - Toggle between Beat Strip and Table View; filter by class, level, and flagged status; export per-beat CSV client-side.
8. **Blind-Spot Panel**:
   - Displays the selected model's DS2 recall for S, V, F, and Q from `analyzeData` / artifacts.

### 1.2 Step 5: Next Steps & Report Export
1. **5-Segment Suggested-Next-Step Indicator**:
   - Visualizes Steps 0–4 (`Record again`, `Keep your report`, `Share it with a doctor`, `Contact a doctor soon`, `Get urgent medical care`) highlighting the active step.
2. **Cards, Disclaimers & Rule Trace**:
   - Renders `urgent`, `tier`, and `nonurgent` cards in order.
   - `"What this analysis cannot tell you"` (open by default in T0 and T1).
   - `"How we decided"` `Accordion` showing `rule_trace` in plain language.
3. **Symptom Checklist Fieldset**:
   - `<fieldset>` with `<legend>Add symptoms (optional)</legend>`, two groups (`"Needs urgent care"` and `"Mention to a doctor"`), 44 px hit targets, and helper line `"Symptoms change the advice only, never the score."`.
4. **Export Controls**:
   - `Print / Save PDF`, `Download JSON` (with `"Include raw signal"` checkbox, unchecked by default), `Copy summary text` button, and `Start over`.

### 1.3 Print Stylesheet (`@media print` in `UploadEcgView.css`)
- A4 page setup (`@page { size: A4; margin: 16mm; }`).
- Hides sidebar, topbar, stepper, interactive buttons, and symptom checkboxes; prints clean header, session facts, verdict, class mix, recommendation cards, cannot-tell list, and mandatory disclaimer.

---

## 2. Verification Commands
- `npm --prefix dashboard_web/frontend test`
- `npm --prefix dashboard_web/frontend run build`
- `node scripts/check_contrast.mjs`
- `pytest tests/`
- `python3 -m pytest dashboard_web/backend/tests/`
- `python3 scripts/verify_r2_final.py`
