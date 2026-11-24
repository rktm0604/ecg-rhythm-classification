# Phase 9 Prompt: Check a Heartbeat View

## 1. Goal & Context
Implement the main user-facing view of the application: **Check a Heartbeat View** (`dashboard_web/frontend/src/views/CheckHeartbeatView.tsx` and `CheckHeartbeatView.css`).
This view allows clinicians, researchers, and students to analyze individual ECG heartbeats and sequences using calibrated machine learning inference, mathematical signal processing, and a multi-component 3-level clinical risk engine.

## 2. Requirements & Domain Rules

### A. Input Controls & Configuration
1. **Model Selector**:
   - Random Forest (default) vs 1D-CNN.
2. **Timeline Mode**:
   - Phase 2 Offline (default: 200 samples centered around R-peak, $R-90 \dots R+109$, $302.8\text{ ms}$ latency).
   - Phase 4 Causal ($200$ samples strictly backward from R-peak, $R-199 \dots R$, $0\text{ ms}$ latency).
   - When Causal is selected, $rr_{\text{next}}$ input field must be disabled and hidden/grayed with explanatory note (*"Future RR interval unavailable in real-time causal mode"*).
3. **Sample Beat Loader**:
   - Fetch sample beats from `/api/samples`.
   - Preset chips for quick loading:
     - Normal Beat ($N$, Record 213, Beat 595)
     - Premature Ventricular Contraction ($V$, Record 232, Beat 617)
     - Supraventricular Ectopic Beat ($S$, Record 232, Beat 983)
     - Fusion Beat ($F$, Record 213, Beat 1402)
     - Unclassifiable Beat ($Q$, Record 105, Beat 2350)
4. **Manual Waveform & RR Inputs**:
   - Textarea for comma or space-separated $200$ numerical samples.
   - CSV row upload option.
   - Numeric inputs for $rr_{\text{prev}}$, $rr_{\text{next}}$ (disabled for causal), and $rr_{\text{local}}$ (auto-calculated default).
5. **Sequence Mode Option**:
   - Toggle to enter or upload a multi-beat sequence (up to 50 beats) to calculate ectopic burden and Heart Rate Variability (HRV) metrics.

### B. Waveform Visualizer
- Recharts-based 200-sample interactive ECG waveform.
- Center R-peak highlight marker at sample index 90 (Offline) or sample index 199 (Causal).
- Shaded band marking estimated QRS complex duration (half-amplitude width).
- Clear amplitude (mV / z-score normalized) and time / sample axes.

### C. Primary Classification & Risk Outputs
1. **Calibrated Probabilities**:
   - Horizontal distribution bars for all 5 AAMI classes ($N, S, V, F, Q$) with distinct class colors, percentages, and normalized Shannon entropy $H \in [0, 1]$.
2. **3-Level Risk Category Badge**:
   - `LOW` (Green / Success, score $< 30$): `CheckCircle` icon.
   - `MODERATE` (Amber / Warning, score $30 \dots 70$): `AlertCircle` icon.
   - `HIGH` (Red / Destructive, score $> 70$): `AlertOctagon` icon.
   - `INCONCLUSIVE` (Gray / Neutral if $Q < 0.50$): `AlertTriangle` icon.
   - Numerical composite risk score $R \in [0, 100]$ displayed prominently.
   - Confidence score $C = (1 - H) \cdot Q$ with low-confidence warning guardrail if $C < 0.60$.

### D. Explainability Panels ("Why" Breakdown)
1. **Mathematical Component Decomposition**:
   - $R = 100 \cdot (0.60 A + 0.25 I + 0.15 M)$
   - $A$: Model severity term (weighted sum of ectopic class probabilities).
   - $I$: Rhythm irregularity term ($PI$ prematurity index and $CPR$ compensatory pause ratio).
   - $M$: Morphology deviation term (robust $z$-scores of R-amplitude, QRS width, and area asymmetry against DS1 normal beats).
2. **Signal Quality Panel**:
   - Overall signal quality score $Q \in [0, 1]$.
   - Flatline fraction $f_{\text{flat}}$, clipping fraction $f_{\text{clip}}$, high-frequency noise fraction $f_{\text{noise}}$.
   - Low-quality warning when $Q < 0.50$ explaining why result is marked `INCONCLUSIVE`.
3. **Model Reliability & DS2 Benchmark Notice**:
   - Real DS2 test set precision and recall for predicted class.
   - Mandatory adjacent warning when recall $< 0.20$ (e.g., F or Q or S) stating that the model has limited sensitivity on this minority class.
4. **Sequence Burden & HRV Summary** (when sequence analyzed):
   - Total beats, counts per class, and ectopic burden percentage ($V+S+F+Q$).
   - Wilson 95% Confidence Interval for ectopic burden.
   - HRV metrics: SDNN, RMSSD, pNN50, and Mean HR in bpm.

## 3. Verification Plan
- Unit tests in `dashboard_web/frontend/src/views/CheckHeartbeatView.test.tsx`:
  - Renders all configuration controls and sample beat chips.
  - Loads sample beat into waveform and triggers `/api/analyze`.
  - Verifies risk badge rendering (score, icon, category text).
  - Verifies low signal quality ($Q < 0.50$) renders `INCONCLUSIVE` badge.
  - Verifies low-recall warning banner for minority classes.
  - Verifies switching to Phase 4 Causal timeline disables $rr_{\text{next}}$ input.
- Vitest suite pass (`npm test -- --run`).
- Production build verification (`npm run build`).
- Full regression suite pass across phases 0..9.
