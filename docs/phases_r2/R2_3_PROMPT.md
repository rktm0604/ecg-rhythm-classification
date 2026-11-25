# Phase R2-3 Prompt: Risk Engine & Mathematical Corrections

## 1. Goal & Context
Phase R2-3 addresses five mathematical, statistical, and signal-processing change requests across the application's risk estimation and signal analysis engine:
- **CR-07 (Morphology Deviation M Saturation & Reference Stats Rebuild)**:
  - Rebuild `reference_stats.json` from all DS1-fit normal (N) beats passed through the exact serving transform (`_safe_zscore` from `pipeline.py`).
  - Calculate robust statistics: $\text{median}$ and $\text{MAD} = \text{median}(|x - \text{median}|)$ for features under the normalized representation.
  - Formula for robust z: $z = |x - \text{median}| / (1.4826 \cdot \max(\text{MAD}, \epsilon))$, with $\epsilon$ from `risk_config.json`.
  - Formula for morphology deviation: $M = \min(1.0, \text{mean}(z) / 3.0)$.
  - Acceptance on DS1-fit N beats: median $M \le 0.35$ and $\ge 90\%$ have $M < 0.8$.
  - Report the distribution of $M$ per class (N, S, V, F, Q) on DS1 validation.
- **CR-08 (QRS Duration via Derivative Method & FWHM Renaming)**:
  - Rename old metric: "R-wave half-amplitude width (FWHM)".
  - Add "QRS duration (estimated)" via derivative method:
    - 0.5–40 Hz zero-phase bandpass filter (Butterworth 2nd-order, `filtfilt`).
    - Slope $= |dx/dt|$. Max slope found in $[\text{R}-150\text{ ms} .. \text{R}+150\text{ ms}]$ ($\pm 54$ samples at 360 Hz).
    - Onset: last sample before R where slope $< 10\%$ of max slope.
    - Offset: first sample after R where slope $< 10\%$ of max slope.
    - QRS duration $(\text{ms}) = (\text{offset} - \text{onset}) / f_s \times 1000$.
  - In UI: shaded QRS window spans exactly $[\text{onset} .. \text{offset}]$ matching the reported duration number.
  - For Phase 4 causal-at-R (window ends at R, sample 199): offset, QRS duration, FWHM right half, and area asymmetry are not computable. Mark "not available (window ends at R)" and define Phase 4 morphology score using available features.
  - Unit tests with synthetic Gaussian QRS of known width ($80\text{ ms} \pm 1\text{ sample}$), flatline, and noise.
- **CR-09 (Pause Metrics: Pause Ratio PR and Pair-Sum Ratio SR)**:
  - Replace ambiguous CPR with:
    - Pause ratio: $PR = rr_{\text{next}} / rr_{\text{ref}}$ (where $rr_{\text{ref}} = rr_{\text{local}}$).
    - Pair-sum ratio: $SR = (rr_{\text{prev}} + rr_{\text{next}}) / (2 \cdot rr_{\text{ref}})$.
  - Pattern labels (heuristic, not tuned, served from `risk_config.json`):
    - $PI < 0.85 \land PR > 1.15 \land SR \in [0.9, 1.1] \implies$ *"pattern consistent with a compensatory pause"*.
    - $PI < 0.85 \land SR < 0.9 \implies$ *"pattern consistent with a reset rhythm"*.
  - For Phase 4 causal-at-R: hide PR and SR with note *"not available in causal-at-R timeline"*.
  - Irregularity: $I = \min(1.0, \max(|\ln(rr_{\text{prev}} / rr_{\text{local}})|, |\ln(rr_{\text{next}} / rr_{\text{local}})|) / \ln 1.5)$.
- **CR-10 (Signal Quality: Quantized Flatline Run)**:
  - Quantization-aware flatline metric:
    - $L_{\text{run}} = \text{longest consecutive run where } |dx| < 0.005 \times (\max(w) - \min(w))$.
    - $L_{\text{ok}} = \text{round}(0.05 \cdot f_s) = 18\text{ samples}$ (50 ms).
    - $f_{\text{flat}} = \max(0.0, (L_{\text{run}} - L_{\text{ok}}) / (N - L_{\text{ok}}))$.
  - Retain clipping $f_{\text{clip}}$ and HF noise $f_{\text{noise}}$; composite $Q = 1 - \max(f_{\text{flat}}, f_{\text{clip}}, f_{\text{noise}})$.
  - Tests: clean synthetic beat has $f_{\text{flat}} = 0.0$; 60% flat signal yields $f_{\text{flat}} \approx 0.6$.
  - Verification: $\ge 95\%$ of DS1-fit normal beats have $Q \ge 0.8$.
- **CR-11 (Risk Threshold Transparency & DS2 Level Distribution Table)**:
  - Label $L1=25.0, L2=60.0$ explicitly as "provisional thresholds" everywhere in UI and config.
  - Add table to `MethodLimitationsView.tsx`: *"How the levels behave on DS2 (evaluated once)"*:
    - Rows: LOW / MODERATE / HIGH.
    - Columns: True class N, S, V, F, Q with counts and Wilson 95% score confidence intervals.
    - Transparently display how many ectopic beats fall into LOW.

---

## 2. Prescriptive Technical Requirements

### A. Reference Stats Generation (`scripts/generate_reference_stats.py`)
1. Create `scripts/generate_reference_stats.py` importing `extract_record_beats` and `_safe_zscore` from `pipeline.py`.
2. Iterate through 18 DS1-fit records (`106, 108, 109, 112, 114, 115, 116, 121, 122, 124, 201, 203, 207, 209, 215, 220, 223, 230`).
3. For each normal beat ($N$):
   - Normalize with `_safe_zscore(window)`.
   - Calculate `qrs_duration_ms` (derivative method), `qrs_fwhm_ms` (half-amplitude), `r_amplitude`, and `area_asymmetry`.
4. Compute median and MAD ($1.4826 \cdot \text{MAD}$) for each feature.
5. Save output to `dashboard_web/backend/reference_stats.json`.
6. Verify acceptance criteria:
   - Median $M \le 0.35$ on DS1-fit normal beats.
   - $\ge 90\%$ of DS1-fit normal beats have $M < 0.8$.
   - $\ge 95\%$ of DS1-fit normal beats have $Q \ge 0.8$.

### B. Signal Analysis Updates (`signal_analysis.py`)
1. Add `filter_bandpass_qrs(waveform, fs=360.0, low=0.5, high=40.0)` using `scipy.signal.butter` and `scipy.signal.filtfilt`.
2. Add `compute_qrs_duration_derivative(waveform, r_peak_idx=90, fs=360.0)` returning `qrs_duration_ms`, `onset_sample`, `offset_sample`, `max_slope`.
3. In `compute_qrs_width_half_amplitude`: rename return keys to clarify FWHM.
4. Update `compute_signal_quality` with quantized run length $L_{\text{run}}$ and $L_{\text{ok}} = \text{round}(0.05 \cdot f_s)$.
5. Update `compute_rhythm_indices` to return `pause_ratio_PR`, `pair_sum_ratio_SR`, `pause_pattern_label`, and `irregularity_I`.

### C. Risk Engine Updates (`risk_engine.py`, `risk_config.json`)
1. In `risk_config.json`, include:
   - `morphology_epsilon`: `1e-4`
   - `pause_thresholds`: `{"pi_premature": 0.85, "pr_pause": 1.15, "sr_min": 0.9, "sr_max": 1.1}`
   - `flatline_tolerances`: `{"span_fraction": 0.005, "ok_duration_sec": 0.05}`
   - `ds2_level_distribution`: precomputed DS2 distribution table with counts and Wilson 95% CIs.
2. In `risk_engine.py`:
   - Compute $M$ using robust $z = |x - \text{median}| / (1.4826 \cdot \max(\text{MAD}, \epsilon))$.
   - In Phase 4 (causal-at-R), compute $M$ using causal features (`r_amplitude` and left-sided duration).

### D. Frontend Updates (`MethodLimitationsView.tsx`, `CheckHeartbeatView.tsx`)
1. In `MethodLimitationsView.tsx`:
   - Replace old IQR/1.349 text with $|x - \text{median}| / (1.4826 \cdot \text{MAD})$.
   - Add DS2 screening level distribution table showing LOW / MODERATE / HIGH counts and Wilson 95% CIs for N, S, V, F, Q.
2. In `CheckHeartbeatView.tsx`:
   - Display both "QRS Duration (estimated)" and "R-wave half-amplitude width (FWHM)".
   - Align shaded QRS canvas region to exact `[onset..offset]` sample bounds.
   - Display PR and SR with descriptive pattern text.

---

## 3. Verification Criteria & Commands
1. Run reference stats generator:
   `PYTHONPATH=. python3 scripts/generate_reference_stats.py`
2. Backend tests:
   `pytest dashboard_web/backend/tests/` (verifying CR-07, CR-08, CR-09, CR-10 tests pass).
3. Full regression suite:
   `pytest tests/ && pytest dashboard_web/backend/tests/ && npm --prefix dashboard_web/frontend test -- --run && npm --prefix dashboard_web/frontend run build`.
