# Phase 10 Prompt: Method & Limitations View

## 1. Goal & Context
Implement the fifth and final view of the Review Dashboard: **Method & Limitations View** (`dashboard_web/frontend/src/views/MethodLimitationsView.tsx` and `MethodLimitationsView.css`).
This view provides complete, rigorous academic documentation of the experimental protocol, feature engineering pipelines, mathematical risk equations, and clinical limitations of the system.

## 2. Requirements & Domain Rules
1. **AAMI Class Mapping Section**:
   - Comprehensive table mapping original MIT-BIH beat annotations to the 5 AAMI standard classes:
     - **N (Non-ectopic / Normal)**: Normal beat (`N`), Left bundle branch block (`L`), Right bundle branch block (`R`), Atrial escape (`e`), Nodal escape (`j`).
     - **S (Supraventricular ectopic)**: Atrial premature (`A`), Aberrant atrial premature (`a`), Nodal premature (`J`), Supraventricular premature (`S`).
     - **V (Ventricular ectopic)**: Premature ventricular contraction (`V`), Ventricular escape (`E`).
     - **F (Fusion)**: Fusion of ventricular and normal beat (`F`).
     - **Q (Unknown / Paced)**: Paced beat (`/`), Fusion of paced and normal (`f`), Unclassifiable (`Q`).
   - Explanation of excluded paced records (`102, 104, 107, 217`) per ANSI/AAMI EC57:1998 guidelines.

2. **Patient-Independent de Chazal Split Protocol**:
   - Detailed justification of the de Chazal et al. (2004) partition vs naive random beat splitting (prevents intra-patient waveform memorization and methodological data leakage).
   - Division of 44 records into DS1 (18 fit + 5 validation) and DS2 (20 held-out test).
   - Support counts and class imbalance across splits.

3. **Offline vs Causal Feature Pipeline & Timing**:
   - Comparative timeline specifications:
     - Phase 2 Offline: $R-90 \dots R+109$ ($302.8\text{ ms}$ latency after R-peak, utilizes future RR interval $rr_{\text{next}}$).
     - Phase 4 Causal: $R-199 \dots R$ ($0\text{ ms}$ real-time latency, strictly backward window, $rr_{\text{next}}$ absent).
   - Signal normalization ($z$-score standardization, $\epsilon = 10^{-8}$) and 30-sample downsampling / interpolation.

4. **Multi-Component Clinical Risk Formula**:
   - Exact mathematical formula:
     $$R = 100 \cdot (0.60 A + 0.25 I + 0.15 M)$$
   - Rigorous definition of components:
     - Model Severity ($A = 1.0 P_V + 0.7 P_S + 0.6 P_F + 0.5 P_Q$).
     - Rhythm Irregularity ($I$ based on $PI = rr_{\text{prev}} / rr_{\text{local}}$ and $CPR = rr_{\text{next}} / rr_{\text{local}}$).
     - Morphology Deviation ($M$ based on robust $z$-scores of R-amplitude, QRS width, and area asymmetry against DS1 normal beats).
   - Thresholds: LOW ($< 30$), MODERATE ($30 \dots 70$), HIGH ($> 70$), INCONCLUSIVE ($Q < 0.50$).
   - Confidence score: $C = (1 - H) \cdot Q$.

5. **Technical Limitations & Ethical Guardrails**:
   - Extreme class imbalance ($88.24\%$ majority class N).
   - Zero recall on F and Q in Random Forest and low S sensitivity.
   - Lead configuration limitation (single lead MLII).
   - Non-medical academic prototype disclaimer.

## 3. Verification Plan
- Unit tests in `MethodLimitationsView.test.tsx`:
  - Renders all 5 documentation sections with headings and tables.
  - Verifies AAMI mapping table content (N, S, V, F, Q symbols).
  - Verifies de Chazal partition records and count (DS1: 22 records, DS2: 20 records).
  - Verifies mathematical risk formulas and component weight definitions.
  - Verifies persistent academic disclaimer and technical limitations.
- Vitest suite pass (`npm test -- --run`).
- Production build verification (`npm run build`).
- Full regression suite pass across phases 0..10.
