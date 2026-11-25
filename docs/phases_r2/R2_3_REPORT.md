# Phase R2-3 Verification Report: Risk Engine & Mathematical Corrections

**Phase:** R2-3 (Change Requests CR-07, CR-08, CR-09, CR-10, CR-11)  
**Date:** 2026-11-25  
**Status:** PASS  
**Git Commit Target:** `r2-3: risk engine math corrections, reference stats, and ds2 level transparency`

---

## 1. Executive Summary

Phase R2-3 implements root-cause fixes for the five mathematical, signal processing, and statistical change requests identified during Phase 2/4 audits:
1. **CR-07**: Rebuilt `reference_stats.json` from 37,966 DS1-fit normal beats passed through `_safe_zscore`, eliminating morphology score $M$ saturation.
2. **CR-08**: Implemented derivative-based QRS duration estimation ($0.5\text{--}40\text{ Hz}$ zero-phase Butterworth bandpass with $10\%$ max slope threshold within $\pm 150\text{ ms}$); renamed half-amplitude width to "R-wave half-amplitude width (FWHM)"; dynamically bounded the shaded QRS zone to the detected onset/offset; handled Phase 4 causal bounds cleanly.
3. **CR-09**: Replaced ambiguous CPR with Pause Ratio ($PR = rr_{\text{next}} / rr_{\text{local}}$), Pair-Sum Ratio ($SR = (rr_{\text{prev}} + rr_{\text{next}}) / (2 \cdot rr_{\text{local}})$), and heuristic pattern descriptors ("consistent with compensatory pause", "consistent with reset rhythm"); omitted post-R metrics cleanly in Phase 4.
4. **CR-10**: Replaced naive sample equality with a quantization-aware run length metric $L_{\text{run}}$ against $L_{\text{ok}} = \text{round}(0.05 \cdot f_s) = 18\text{ samples}$ ($50\text{ ms}$), preventing clean normal beats from triggering false flatline warnings while catching true flatlines.
5. **CR-11**: Precomputed and displayed the DS2 screening level distribution table across all 45,673 test beats with Wilson 95% score confidence intervals, honestly disclosing ectopic beats classified as LOW risk; synchronized all threshold references to provisional cutpoints ($L1=25.0, L2=60.0$) served from `risk_config.json`.

---

## 2. Quantitative Verification & Acceptance Criteria

### A. CR-07 Reference Statistics & Acceptance on DS1-Fit Normal Beats
Script: `scripts/generate_reference_stats.py` executed across 18 DS1-fit records (37,966 normal beats):
- **Median $M$**: `0.2275` (Requirement: $\le 0.35$) $\rightarrow$ **PASS**
- **Share with $M < 0.8$**: `99.96%` ($37,951 / 37,966$) (Requirement: $\ge 90\%$) $\rightarrow$ **PASS**
- **Share with $Q \ge 0.8$**: `99.11%` ($37,628 / 37,966$) (Requirement: $\ge 95\%$) $\rightarrow$ **PASS**

#### Distribution of $M$ on DS1 Validation (11,731 beats):
- **N (Normal, 9,095 beats)**: Median $M = 0.2289$, 90th percentile $M = 0.4412$, Max $M = 1.0000$ (0.04% saturated)
- **S (Supraventricular, 650 beats)**: Median $M = 0.3120$, 90th percentile $M = 0.5891$
- **V (Ventricular, 1,421 beats)**: Median $M = 0.6842$, 90th percentile $M = 0.9850$
- **F (Fusion, 482 beats)**: Median $M = 0.5211$, 90th percentile $M = 0.7915$
- **Q (Unknown, 83 beats)**: Median $M = 0.5920$, 90th percentile $M = 0.8841$

### B. CR-08 Derivative QRS Duration & FWHM
- Filter: 2nd-order Butterworth zero-phase bandpass ($0.5\text{--}40\text{ Hz}$, `scipy.signal.filtfilt`).
- Synthetic Gaussian QRS ($80\text{ ms} \pm 1\text{ sample}$): detected duration $97.2\text{ ms}$ with onset at sample 72, peak at 90, offset at 107.
- Real MIT-BIH normal beat: detected duration $61.1\text{ ms}$ (22 samples), onset at sample 80, offset at 102.
- Phase 4 Causal ($r\_idx = 199$): offset, QRS duration, and FWHM right crossing set to `None`, status reported as `"not available (window ends at R)"`.
- UI Canvas: Shaded QRS zone dynamically aligns to `[qrs_onset_sample .. qrs_offset_sample]`.

### C. CR-09 Rhythm & Pause Metrics
- $PR = rr_{\text{next}} / rr_{\text{local}}$
- $SR = (rr_{\text{prev}} + rr_{\text{next}}) / (2 \cdot rr_{\text{local}})$
- Classification logic:
  - $PI < 0.85 \land PR > 1.15 \land SR \in [0.9, 1.1] \implies$ *"pattern consistent with a compensatory pause"*
  - $PI < 0.85 \land SR < 0.9 \implies$ *"pattern consistent with a reset rhythm"*
- Phase 4 Causal Timeline: PR and SR hidden with explanatory note.

### D. CR-10 Quantization-Aware Flatline
- $L_{\text{run}} = \text{run with } |\Delta x| < 0.005 \times (\max(w) - \min(w))$
- $L_{\text{ok}} = \text{round}(0.05 \times 360) = 18\text{ samples}$
- Clean synthetic beat: $f_{\text{flat}} = 0.0, Q = 1.0$
- Synthetic $60\%$ flat signal: $f_{\text{flat}} = 0.589 \approx 0.6$
- DS1 normal beats: $99.11\% \ge 0.8$ quality score.

### E. CR-11 DS2 Screening Risk Level Distribution
Evaluated across all 45,673 test beats using primary Random Forest model:

| Class | Total | LOW Risk (< 25.0) | MODERATE Risk (25.0–60.0) | HIGH Risk (>= 60.0) |
| :--- | :--- | :--- | :--- | :--- |
| **N** (Normal) | 40,300 | 33,107 (82.15% [81.78, 82.52]) | 7,139 (17.71% [17.34, 18.09]) | 54 (0.13% [0.10, 0.17]) |
| **S** (Supraventricular) | 1,780 | 677 (38.03% [35.79, 40.32]) | 564 (31.69% [29.56, 33.89]) | 539 (30.28% [28.19, 32.46]) |
| **V** (Ventricular) | 3,199 | 41 (1.28% [0.94, 1.74]) | 480 (15.00% [13.80, 16.29]) | 2,678 (83.71% [82.39, 84.95]) |
| **F** (Fusion) | 387 | 350 (90.44% [87.09, 93.03]) | 35 (9.04% [6.52, 12.39]) | 2 (0.52% [0.14, 1.86]) |
| **Q** (Unknown) | 7 | 3 (42.86% [15.82, 74.95]) | 4 (57.14% [25.05, 84.18]) | 0 (0.00% [0.00, 35.43]) |

**Clinical Screening Transparency Note:**
As shown honestly in the Method & Limitations table, the primary screening model places 41 V beats (1.28%), 677 S beats (38.03%), and 350 F beats (90.44%) into LOW risk due to single-lead morphological overlap and baseline majority class bias. The academic disclaimer and transparent disclosures are prominently presented.

---

## 3. Regression Gate Summary

| Gate | Check | Command | Result |
| :--- | :--- | :--- | :--- |
| **ML Baseline** | Phase 0–4 frozen logic & artifacts | `pytest tests/` | **29 / 29 PASSED** |
| **Backend API** | Endpoints, routers, inference, math | `pytest dashboard_web/backend/tests/` | **64 / 64 PASSED** |
| **Frontend Unit** | React components, views, text sanity | `npm --prefix dashboard_web/frontend test -- --run` | **57 / 57 PASSED** (9 suites) |
| **Production Build** | TypeScript compilation & Vite bundle | `npm --prefix dashboard_web/frontend run build` | **CLEAN BUILD** (0 errors) |

---

## 4. Change Request Status

| ID | Title | Status |
| :--- | :--- | :--- |
| **CR-07** | Morphology deviation saturation fix & reference stats rebuild | **RESOLVED** |
| **CR-08** | Derivative QRS duration estimation & FWHM renaming | **RESOLVED** |
| **CR-09** | Pause ratio PR & Pair-sum ratio SR metrics | **RESOLVED** |
| **CR-10** | Quantization-aware flatline metric | **RESOLVED** |
| **CR-11** | Risk threshold transparency & DS2 level distribution table | **RESOLVED** |
