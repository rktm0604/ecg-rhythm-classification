# PHASE 4 PROMPT: Signal Analysis and Risk Scoring Engine

## 1. Goal
Implement a mathematical signal-analysis and risk-scoring engine in `dashboard_web/backend/app/` (`signal_analysis.py` and `risk_engine.py`). Compute explicit physical waveform metrics (half-amplitude QRS width in ms, R amplitude and polarity, area asymmetry, heart rate, prematurity index, compensatory pause ratio) and signal quality score ($Q \in [0, 1]$). Compute multi-component risk score $R \in [0, 100]$ based on model severity $A$, rhythm irregularity $I$, and morphology deviation $M$, categorizing beats into LOW, MODERATE, and HIGH risk levels with confidence estimation $C = (1 - H) \times Q$. Support multi-beat sequence analysis (ectopic burden with Wilson score intervals, SDNN, RMSSD, pNN50, and 90th-percentile sequence level). Store all constants in `risk_config.json`. Unit test with synthetic signals of known exact mathematical solutions.

## 2. Exact Files to Implement
```
dashboard_web/backend/
├── app/
│   ├── signal_analysis.py   # Pure NumPy/SciPy waveform metrics and signal quality Q
│   └── risk_engine.py       # Risk score R, 3-level categorizer, confidence C, sequence burden
├── risk_config.json         # Externalized weights, provisional thresholds, confidence cut points
└── tests/
    ├── test_signal_analysis.py # Synthetic signals with known mathematical properties
    └── test_risk_engine.py     # Boundary tests at L1/L2, monotonicity tests, sequence burden tests
```

## 3. Mathematical Formulations & Exact Algorithms

### 3.1 Waveform Analysis (`signal_analysis.py`)
- **Sampling Frequency:** $f_s = 360\text{ Hz}$. Window length: 200 samples.
- **R-Peak Index:** $R_{\text{idx}} = 90$ for Phase 2; $R_{\text{idx}} = 199$ for Phase 4.
- **Baseline:** Median of the first 20 samples of the window:
  $$\text{baseline} = \text{median}(x[0:20])$$
- **R Amplitude & Polarity:**
  - Let $\Delta x = x - \text{baseline}$.
  - Peak sample $x_{\text{peak}} = \Delta x[R_{\text{idx}}]$.
  - $\text{polarity} = +1$ if $x_{\text{peak}} \ge 0$ else $-1$.
  - $\text{amplitude} = |x_{\text{peak}}|$.
- **Half-Amplitude QRS Width (ms):**
  - Half-amplitude threshold: $y_{\text{half}} = \text{baseline} + 0.5 \times x_{\text{peak}}$.
  - Find left crossing $i_{\text{left}}$ scanning leftwards from $R_{\text{idx}}$ until $\Delta x \le 0.5 x_{\text{peak}}$ (or 0).
  - Find right crossing $i_{\text{right}}$ scanning rightwards from $R_{\text{idx}}$ until $\Delta x \le 0.5 x_{\text{peak}}$ (or end).
  - Interpolate fractional sample crossings linearly.
  - $\text{width\_samples} = i_{\text{right}} - i_{\text{left}}$.
  - $\text{width\_ms} = \text{width\_samples} \times \frac{1000}{360}$.
- **Area Asymmetry:**
  - Rectified deviation: $y = |x - \text{baseline}|$.
  - $A_{\text{left}} = \sum_{i=0}^{R_{\text{idx}}} y[i]$, $A_{\text{right}} = \sum_{i=R_{\text{idx}}}^{199} y[i]$.
  - $\text{asymmetry} = \frac{A_{\text{right}} - A_{\text{left}}}{A_{\text{right}} + A_{\text{left}} + 10^{-12}} \in [-1, 1]$.
- **Heart Rate & Interval Indices:**
  - $\text{HR}_{\text{prev}} = \frac{60 \times 360}{\text{rr\_prev}}$ (bpm).
  - $\text{HR}_{\text{next}} = \frac{60 \times 360}{\text{rr\_next}}$ (bpm, if $\text{rr\_next}$ present).
  - Prematurity Index: $\text{PI} = \frac{\text{rr\_prev}}{\text{rr\_local}}$.
  - Compensatory Pause Ratio: $\text{CPR} = \frac{\text{rr\_prev} + \text{rr\_next}}{2 \times \text{rr\_local}}$ (Phase 2 only; Phase 4 reports `null` with explicit message).
- **Signal Quality ($Q \in [0, 1]$):**
  - $f_{\text{flat}}$: Fraction of consecutive sample differences $|\Delta x| < 10^{-6}$.
  - $f_{\text{clip}}$: Fraction of samples outside $[R_{\text{idx}}-5, R_{\text{idx}}+5]$ within $0.1\%$ of window min or max.
  - $f_{\text{noise}}$: High frequency energy above 40 Hz via FFT divided by total energy:
    $$f_{\text{noise}} = \text{clip}\left(\frac{\text{Energy}_{>40\text{Hz}}}{\text{Energy}_{\text{total}}} \cdot \frac{1}{0.3}, 0, 1\right)$$
  - $Q = 1 - \max(f_{\text{flat}}, f_{\text{clip}}, f_{\text{noise}})$.
  - If $Q < 0.5$: Flag `is_inconclusive = True` with primary quality defect reason; no risk level shown.

### 3.2 Risk Scoring Engine (`risk_engine.py`)
- **Model Severity $A \in [0, 1]$:**
  $$A = \sum_{c \in \{N,S,V,F,Q\}} w_c \cdot p_c$$
  Provisional weights: $w_N = 0.0, w_S = 0.5, w_V = 0.9, w_F = 0.7, w_Q = 0.5$.
- **Rhythm Irregularity $I \in [0, 1]$:**
  $$I = \min\left(1, \frac{\max\left(|\ln(\text{rr\_prev\_ratio})|, |\ln(\text{rr\_next\_ratio})|\right)}{\ln(1.5)}\right) \quad (\text{Phase 4: past ratio only})$$
- **Morphology Deviation $M \in [0, 1]$:**
  - Robust z-score: $z_k = \frac{|x_k - \text{median}_k|}{1.4826 \cdot \text{MAD}_k}$ for $k \in \{\text{QRS width}, \text{R amplitude}, \text{area asymmetry}\}$.
  - Reference parameters taken from `reference_stats.json`.
  - $M = \min\left(1, \frac{\bar{z}}{3}\right)$, where $\bar{z} = \frac{1}{3}\sum z_k$.
- **Composite Risk Score $R \in [0, 100]$:**
  $$R = 100 \times (0.60 A + 0.25 I + 0.15 M)$$
- **3 Risk Levels:**
  - LOW: $R < L_1$ (Provisional $L_1 = 25$)
  - MODERATE: $L_1 \le R < L_2$ (Provisional $L_2 = 60$)
  - HIGH: $R \ge L_2$
  - Each level displayed with text label + icon; labeled "provisional thresholds".
- **Confidence $C \in [0, 1]$:**
  - $C = (1 - H) \cdot Q$.
  - Cut points: Low ($C < 0.4$), Medium ($0.4 \le C < 0.7$), High ($C \ge 0.7$).
  - Guardrail: HIGH risk with Low confidence displays: *"High score, low confidence: do not over-interpret"*.

### 3.3 Sequence Burden Metrics (`risk_engine.py`)
- Up to 50 consecutive beat windows:
  - Ectopic burden: $\frac{\text{non-N beats}}{\text{total beats}}$.
  - Wilson 95% Confidence Intervals for class proportions:
    $$w = \frac{p + \frac{z^2}{2n} \pm z \sqrt{\frac{p(1-p)}{n} + \frac{z^2}{4n^2}}}{1 + \frac{z^2}{n}} \quad (z = 1.95996)$$
  - Heart Rate Variability metrics:
    - $\text{SDNN} = \text{std}(\text{RR}) \times \frac{1000}{360}$ (ms)
    - $\text{RMSSD} = \sqrt{\text{mean}(\Delta \text{RR}^2)} \times \frac{1000}{360}$ (ms)
    - $\text{pNN50} = \frac{\text{count}(|\Delta \text{RR}| > 50\text{ ms})}{\text{total differences}}$
  - Sequence overall risk level: 90th percentile of individual beat scores.

## 4. Acceptance Criteria
1. Synthetic signals verify exact mathematical properties:
   - Pure triangular QRS wave yields exact half-amplitude width.
   - Flatline signal yields $f_{\text{flat}} \approx 1.0$ and $Q < 0.5$ (INCONCLUSIVE QUALITY).
   - Clipped square pulse yields $f_{\text{clip}} > 0.5$ and $Q < 0.5$.
   - High-frequency sinusoidal noise (>60 Hz) yields $f_{\text{noise}} \approx 1.0$ and $Q < 0.5$.
2. Boundary tests pass at exact threshold edges ($R = 24.99 \to \text{LOW}$, $R = 25.0 \to \text{MODERATE}$, $R = 59.99 \to \text{MODERATE}$, $R = 60.0 \to \text{HIGH}$).
3. Monotonicity property holds: increasing $p_V$ strictly never decreases $R$.
4. All weights and thresholds externalized to `risk_config.json`.
5. Full regression gate passes cleanly.
