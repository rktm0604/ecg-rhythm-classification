# Phase R2-6 Prompt: Pan-Tompkins R-Peak Detector & `/api/ecg/analyze` Pipeline

## 1. Goal & Context
Phase R2-6 implements:
1. **Classical Pan-Tompkins QRS/R-Peak Detector**:
   A deterministic, high-performance Pan-Tompkins algorithm optimized for $f_s = 360\text{ Hz}$ that operates on single-lead ECG signals.
2. **Detector Validation Script (`scripts/validate_rpeak_detector.py`)**:
   A rigorous benchmark against all 43 MIT-BIH records in local data (`ds1` and `ds2`), evaluating Sensitivity ($Se$), Positive Predictivity ($+P$), and F1 score against reference annotations (`wfdb`). Acceptance threshold: overall $Se \ge 99.0\%$, $+P \ge 99.0\%$.
3. **Stateless Multi-Beat Analysis Endpoint (`POST /api/ecg/analyze`)**:
   Accepts WAV audio input, validates & decodes (reusing Phase R2-5 `validate_and_decode_wav`), runs the Pan-Tompkins detector, computes rhythm/interval features ($rr_{\text{prev}}$, $rr_{\text{next}}$, $rr_{\text{local}}$), extracts standardized 200-sample beat windows, runs multi-class inference (`Random Forest` or `1D-CNN`), evaluates waveform morphology and risk metrics for each beat, and computes recording-wide rhythm statistics and ectopic burdens.

---

## 2. Technical Specifications

### A. Pan-Tompkins Algorithm Specification (`dashboard_web/backend/app/rpeak_detector.py`)
Implementation steps:
1. **Bandpass Filtering (5–15 Hz)**:
   - 2nd-order Butterworth bandpass filter with cutoff frequencies $5.0\text{ Hz}$ and $15.0\text{ Hz}$.
   - Applied via zero-phase filtering (`scipy.signal.filtfilt`) to avoid phase distortion.
2. **Derivative Filter**:
   - 5-point derivative operator:
     $$y[n] = \frac{1}{8} \left( 2x[n] + x[n-1] - x[n-3] - 2x[n-4] \right)$$
     Provides slope approximation with linear phase delay.
3. **Squaring**:
   - $y[n] = x^2[n]$: amplifies large slopes and makes all samples non-negative.
4. **Moving Window Integrator (MWI)**:
   - Window size $W = \text{round}(0.150 \cdot f_s) = 54\text{ samples}$ at $f_s = 360\text{ Hz}$.
   - Uniform moving average / sum:
     $$y[n] = \frac{1}{W} \sum_{k=0}^{W-1} x[n - k]$$
5. **Adaptive Dual-Thresholding & Peak Detection**:
   - Initial learning window: first 2 seconds of the recording.
     - $SPKI = 0.33 \times \max(MWI[0 : 2 \cdot f_s])$
     - $NPKI = 0.5 \times \text{mean}(MWI[0 : 2 \cdot f_s])$
     - Thresholds: $TH1 = NPKI + 0.25(SPKI - NPKI)$, $TH2 = 0.5 \cdot TH1$.
   - Blanking period: refractory period of $200\text{ ms}$ (72 samples at 360 Hz) after any detected peak.
   - For each local peak in MWI:
     - If peak $> TH1$: classified as QRS/signal peak.
       $$SPKI \leftarrow 0.125 \cdot \text{PEAK} + 0.875 \cdot SPKI$$
       Update running $RR_{\text{avg}}$ (average of last 8 RR intervals).
     - If peak $\le TH1$: classified as noise peak.
       $$NPKI \leftarrow 0.125 \cdot \text{PEAK} + 0.875 \cdot NPKI$$
     - Recalculate $TH1 \leftarrow NPKI + 0.25(SPKI - NPKI)$ and $TH2 \leftarrow 0.5 \cdot TH1$.
   - Searchback for missed beats:
     - If elapsed interval since last detected peak exceeds $1.66 \cdot RR_{\text{avg}}$, scan between last peak $+ 72$ samples and current position for local maxima exceeding $TH2$.
     - If found, classify as signal peak and update $SPKI$ and $RR_{\text{avg}}$.
6. **Local Alignment to Raw / Bandpassed R-Peak Apex**:
   - The MWI peak is delayed relative to the true QRS R-wave apex.
   - Search in a window of $[-36, +36]\text{ samples}$ ($\pm 100\text{ ms}$) around the MWI peak in the bandpassed/raw signal for the absolute maximum apex $\max |x[n]|$.
   - Return sorted list of integer sample indices representing detected R-peaks.

### B. Validation Benchmark (`scripts/validate_rpeak_detector.py`)
- Reads all 43 MIT-BIH recordings (23 in DS1, 20 in DS2).
- Extracts true reference annotations from `.atr` files.
- Filters reference annotations to beat annotations ($N, L, R, B, A, a, J, S, V, r, F, e, j, n, E, /, f, Q, ?$).
- Matching tolerance: $\pm 150\text{ ms}$ (54 samples at 360 Hz) per ANSI/AAMI EC57.
- Computes $TP$, $FP$, $FN$, $Se = TP / (TP + FN)$, $+P = TP / (TP + FP)$, and $F_1$.
- Outputs a clean terminal table and saves JSON benchmark report.
- Acceptance threshold: overall $Se \ge 99.0\%$, $+P \ge 99.0\%$.

### C. Analysis Endpoint Specification (`POST /api/ecg/analyze`)
- **Input**:
  - `file: UploadFile = File(...)` (WAV file, 5–60s)
  - `model: str = Form("Random Forest")` (options: "Random Forest", "1D-CNN")
  - `timeline_mode: str = Form("phase2_offline")` (options: "phase2_offline", "phase4_causal")
- **Process**:
  1. Intake & decode WAV via `validate_and_decode_wav(file_bytes, filename)`.
  2. Run `pan_tompkins_detector(signal_360, fs=360.0)`.
  3. If $< 2$ beats detected, return 422 with explanation ("Insufficient cardiac cycles detected").
  4. Extract RR intervals:
     - $rr_{\text{prev}}[i] = R_i - R_{i-1}$ (for $i=0$: $R_1 - R_0$)
     - $rr_{\text{next}}[i] = R_{i+1} - R_i$ (for $i = k-1$: $rr_{\text{prev}}[i]$)
     - $rr_{\text{local}}[i] = \text{median of preceding up to 10 intervals}$ (at least 1 interval)
  5. Segment 200-sample beat windows:
     - Phase 2 offline: $[R_i - 90 .. R_i + 109]$. If boundary clipped, reflect or zero-pad with notation.
     - Phase 4 causal: $[R_i - 199 .. R_i]$. If boundary clipped, reflect or zero-pad with notation.
     - Standardize each window via `_safe_zscore`.
  6. Run model prediction (`inference_service.predict_beat`), waveform analysis (`analyze_waveform`), and risk scoring (`risk_engine.compute_risk`) for every beat.
  7. Compute recording-level summary statistics:
     - Total beats detected
     - Heart rate stats: mean HR, min HR, max HR (BPM based on instantaneous RR intervals)
     - Ectopic counts and burdens:
       - $S$ count and % burden
       - $V$ count and % burden
       - $F$ count and % burden
       - $Q$ count and % burden
     - Overall screening risk level: highest observed risk level across all beats ($LOW, MODERATE, HIGH$)
     - Pause detection count ($RR > 2.0\text{ s}$ / 720 samples)
  8. Return structured `EcgAnalyzeResponse`.

---

## 3. Acceptance Criteria
1. `rpeak_detector.py` implemented and passes all unit tests.
2. `scripts/validate_rpeak_detector.py` achieves overall $Se \ge 99.0\%$ and $+P \ge 99.0\%$ across all 43 records.
3. `POST /api/ecg/analyze` successfully processes multi-beat ECG recordings, returning correct per-beat classifications, risk scores, and recording aggregates.
4. Stateless execution preserved (zero disk writes).
5. All regression test suites pass green (ML 29/29, Backend tests, Vitest 58/58, clean production build).
