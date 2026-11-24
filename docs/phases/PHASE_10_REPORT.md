# Phase 10 Report: Method & Limitations View

## 1. Summary of Changes
- Implemented **Method & Limitations View** (`dashboard_web/frontend/src/views/MethodLimitationsView.tsx`, `MethodLimitationsView.css`):
  - **1. ANSI/AAMI EC57:1998 Five-Class Mapping Standard**:
    - Comprehensive interactive table mapping 15+ MIT-BIH rhythm annotations to canonical classes N, S, V, F, Q.
    - Clinical hemodynamics and DS2 test set support counts (N: 40,300, S: 1,780, V: 3,199, F: 387, Q: 7).
    - Note on excluded paced records (`102, 104, 107, 217`) per AAMI guidelines.
  - **2. Patient-Independent Record Partition Protocol**:
    - Mathematical justification of the de Chazal et al. (IEEE TBME, 2004) split preventing intra-patient data leakage.
    - Division of 44 records: DS1 Fit (18 records, 37,966 beats), DS1 Validation (5 records, 11,731 beats), DS2 Final Test (20 records, 45,673 beats).
  - **3. Offline vs Causal Signal Windowing & Latency**:
    - Detailed comparative specifications: Phase 2 Offline ($R-90 \dots R+109$, $302.8\text{ ms}$ latency with $rr_{\text{next}}$) vs Phase 4 Causal ($R-199 \dots R$, $0\text{ ms}$ real-time latency, strictly backward window).
    - Preprocessing details: z-score standardization ($z = (x - \mu) / (\sigma + 10^{-8})$) and 30-sample linear interpolation.
  - **4. Mathematical Multi-Component Risk Scoring Formulation**:
    - Composite formula callout: $R = 100 \times [0.60 \times A + 0.25 \times I + 0.15 \times M]$.
    - Model Severity ($A = 1.0 P_V + 0.7 P_S + 0.6 P_F + 0.5 P_Q$).
    - Rhythm Irregularity ($I$ from $PI = rr_{\text{prev}} / rr_{\text{local}}$ and $CPR = rr_{\text{next}} / rr_{\text{local}}$).
    - Morphology Deviation ($M$ from robust $z$-scores of R-amplitude, QRS width, and area asymmetry against DS1 normal beats).
    - 3-level Risk Category thresholds: LOW ($R < 30$), MODERATE ($30 \le R \le 70$), HIGH ($R > 70$), and INCONCLUSIVE ($Q < 0.50$).
    - Confidence score $C = (1 - H) \cdot Q$ with normalized Shannon entropy.
  - **5. Technical Limitations & Clinical Guardrails**:
    - Extreme class imbalance ($88.24\%$ majority class N).
    - Zero recall on minority classes (F & Q) in Random Forest and low sensitivity on S.
    - Single-lead MLII limitation.
    - Signal quality guardrail ($Q < 0.50 \to \text{INCONCLUSIVE}$).
    - Mandatory prominent academic disclaimer callout.
- **Routing & Navigation**:
  - Wired `MethodLimitationsView` in `App.tsx` router under `activeView === 'method'`.
  - Replaced `ViewPlaceholder` with fully functional views across all 6 navigation targets.
- **Unit Testing**:
  - Created `MethodLimitationsView.test.tsx` (6 unit tests): verifying headers, AAMI mapping table, de Chazal partition records, causal vs offline timing, mathematical formulas, limitations, and mandatory disclaimer.

## 2. Verification & Test Output
- `pytest tests/`: **29 passed** (original baseline suite).
- `pytest dashboard_web/backend/tests/`: **38 passed** (backend artifacts, inference parity, signal analysis, risk engine).
- `npm test -- --run`: **44 passed across 7 test suites** (`App.test.tsx`, `OverviewView.test.tsx`, `ModelComparisonView.test.tsx`, `OfflineVsCausalView.test.tsx`, `TestPredictionsView.test.tsx`, `CheckHeartbeatView.test.tsx`, `MethodLimitationsView.test.tsx`).
- `npm run build`: Production build cleanly succeeded with 0 errors.
