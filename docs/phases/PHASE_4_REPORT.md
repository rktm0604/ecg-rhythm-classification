# Phase 4 Report: Signal Analysis & Risk Engine

**Phase:** Phase 4: Signal-Analysis and Risk-Score Engine  
**Date:** 2026-11-25  
**Author:** Lead Engineer  
**Status:** Verification Passed, Gate Cleared  

---

## 1. Executive Summary & Deliverables

Phase 4 implemented the mathematical signal-analysis routines and the clinical-analogue screening risk engine for the "Check a Heartbeat" tool. All algorithms operate purely on NumPy/SciPy without dependencies on uncommitted runtime data. All parameters, weights, and cut points are managed externally in `dashboard_web/backend/risk_config.json`.

### Deliverables:
1. **`dashboard_web/backend/risk_config.json`**:
   - Model severity weights $w_c$: $N=0.0, S=0.5, V=0.9, F=0.7, Q=0.5$.
   - Composite risk formula weights: $w_A=0.60, w_I=0.25, w_M=0.15$.
   - Screening thresholds: Provisional $L_1=25.0, L_2=60.0$.
   - Confidence cutoffs: Low ($<0.4$), Medium ($[0.4, 0.7)$), High ($\ge 0.7$).
2. **`dashboard_web/backend/app/signal_analysis.py`**:
   - `compute_baseline`: Median of first 20 window samples.
   - `compute_r_amplitude_and_polarity`: Peak absolute deviation and polarity sign from baseline.
   - `compute_qrs_width_half_amplitude`: Width at 50% amplitude using linear sub-sample crossing interpolation ($QRS_{\text{ms}} = \frac{\Delta\text{samples}}{360} \times 1000$).
   - `compute_area_asymmetry`: Symmetric area ratio about R-peak, excluding center sample.
   - `compute_rhythm_indices`: Instantaneous heart rate (bpm), prematurity index ($PI$), and compensatory pause ratio ($CPR$, Phase 2 only).
   - `compute_signal_quality`: Signal quality $Q = 1 - \max(f_{\text{flat}}, f_{\text{clip}}, f_{\text{noise}})$. Flags `is_inconclusive` if $Q < 0.5$.
3. **`dashboard_web/backend/app/risk_engine.py`**:
   - Model severity score $A = \sum_c w_c \cdot p_c$.
   - Rhythm irregularity $I = \min(1, \max(|\ln(rr_{\text{prev\_ratio}})|, |\ln(rr_{\text{next\_ratio}})|) / \ln(1.5))$.
   - Morphology deviation $M = \min(1, \text{mean}(z_{\text{robust}}) / 3)$ using normal reference medians and MADs from DS1.
   - Composite risk score $R = 100 \cdot (w_A A + w_I I + w_M M) \in [0, 100]$.
   - 3-level categorizer: LOW ($R < L_1$), MODERATE ($L_1 \le R < L_2$), HIGH ($R \ge L_2$).
   - Confidence score $C = (1 - H) \cdot Q$.
   - Sequence burden aggregator: Ectopic burden percentage, Wilson score 95% confidence intervals, HRV time-domain metrics (SDNN, RMSSD, pNN50), and 90th percentile sequence risk level.
4. **`dashboard_web/backend/app/routers/analyze.py` & `schemas.py`**:
   - Integrated full pipeline into `POST /api/analyze`.
   - Added DS2 class-specific test recall and model reliability warning when recall $< 0.20$.
   - Added support for sequence of beats (up to 50 beats) returning `SequenceSummaryData`.
5. **Unit & Integration Tests**:
   - `dashboard_web/backend/tests/test_signal_analysis.py`: 10 tests verifying synthetic waveforms with known analytical answers.
   - `dashboard_web/backend/tests/test_risk_engine.py`: 8 tests verifying boundaries, monotonicity, guardrails, and HRV.
   - `dashboard_web/backend/tests/test_inference.py`: Extended end-to-end endpoint tests for `/api/analyze`.

---

## 2. Decision Stops Confirmed

- **Design Severity Weights:** $w = \{N: 0.0, S: 0.5, V: 0.9, F: 0.7, Q: 0.5\}$.
- **Formula Weights:** $w_A = 0.60$ (model severity), $w_I = 0.25$ (rhythm irregularity), $w_M = 0.15$ (morphology deviation).
- **Provisional Thresholds:** $L_1 = 25.0, L_2 = 60.0$.
- **Signal Quality Guardrail:** If $Q < 0.5$, risk level is strictly assigned `INCONCLUSIVE` (`level_text: "Inconclusive Quality"`), suppression of numeric risk tier, and artifact defect rationale displayed.
- **Low-Confidence Warning:** If $R \ge 60$ and confidence is Low, explicit warning provided: *"High score, low confidence: do not over-interpret"*.

---

## 3. Test Verification & Exact Mathematical Benchmarks

| Test Target | Metric / Property | Expected Result | Verified Result | Status |
|---|---|---|---|---|
| Triangle Wave QRS Width | Half-amp crossing width | 10 samples (27.78 ms) | 10.0 samples (27.78 ms) | PASSED |
| Symmetric Pulse Asymmetry | Ratio about R-peak | 0.0 | 0.0000 | PASSED |
| Flatline Artifact | Quality $Q$ score | $0.0$ ($f_{\text{flat}}=1.0$) | $0.0$, `is_inconclusive=True` | PASSED |
| 60 Hz Noise (>40 Hz) | Quality $Q$ score | $0.0$ ($f_{\text{noise}}=1.0$) | $0.0$, `is_inconclusive=True` | PASSED |
| Instantaneous HR | 360 samples at 360 Hz | 60.0 bpm | 60.0 bpm | PASSED |
| Wilson 95% CI | $k=5, n=10$ | $[0.237, 0.763]$ | $[0.237, 0.763]$ | PASSED |
| Risk Score Thresholds | $R < 25.0, 25.0 \le R < 60.0, R \ge 60.0$ | LOW, MODERATE, HIGH | Exact boundary match | PASSED |
| Monotonicity w.r.t $p_V$ | $p_V \in [0, 1] \implies R \uparrow$ | Strictly non-decreasing | Monotonic across 11 grid points | PASSED |
| Sequence Ectopic Burden | 2 V out of 10 beats | 20.0% ($0.20$) | 0.2000 | PASSED |

---

## 4. Full Regression Gate Results

```bash
pytest tests/ && pytest dashboard_web/backend/tests/ && npm --prefix dashboard_web/frontend test -- --run && npm --prefix dashboard_web/frontend run build
```

1. **Legacy Baseline Tests:** 29 passed (34 subtests).
2. **Backend Unit Tests:** 38 passed (100% pass rate).
3. **Frontend Vitest Suite:** 5 passed (100% pass rate).
4. **Frontend TypeScript & Vite Build:** Success in 937ms (`dist/` generated cleanly).
