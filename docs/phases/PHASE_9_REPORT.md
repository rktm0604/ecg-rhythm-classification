# Phase 9 Report: Check a Heartbeat View (Main User View)

## 1. Summary of Changes
- Implemented the primary user view of the application: **Check a Heartbeat View** (`dashboard_web/frontend/src/views/CheckHeartbeatView.tsx`, `CheckHeartbeatView.css`):
  - **Interactive Configuration & Inputs**:
    - Inference model selector: `Random Forest` (default, DS2 F1: 0.3860) and `1D-CNN` (DS2 F1: 0.2855).
    - Timeline mode selector: `Phase 2 Offline` (default, R-90..R+109, 302.8ms latency) vs `Phase 4 Causal` (R-199..R, 0ms latency).
    - Auto-disabled `rr_next` input with explanatory notice when Causal timeline mode is active (future context unavailable in real-time).
    - Preset sample beat chips dynamically loaded from `/api/samples` (Normal N 213, VEB V 232, SVEB S 232, Fusion F 213, Unclassifiable Q 105).
    - Waveform samples input textarea supporting pasted comma/space-separated values and direct CSV/text file upload with real-time length tracking (200 samples required).
    - RR interval inputs for $rr_{\text{prev}}$, $rr_{\text{next}}$, and $rr_{\text{local}}$ in samples at 360 Hz.
  - **ECG Waveform Visualizer**:
    - Recharts-based responsive 200-sample ECG trace (`ResponsiveContainer`, `LineChart`, `Line`).
    - Dynamic R-peak vertical reference line at index 90 (Offline) or index 199 (Causal).
    - Shaded QRS duration zone (`ReferenceArea`) and baseline reference line ($y = 0$).
  - **Clinical Decision & Risk Categorization**:
    - Prominent **3-level Risk Category Badge**:
      - `LOW` (Green / Success, score $< 30$): `CheckCircle` icon.
      - `MODERATE` (Amber / Warning, score $30 \dots 70$): `AlertCircle` icon.
      - `HIGH` (Red / Destructive, score $> 70$): `AlertOctagon` icon.
      - `INCONCLUSIVE` (Gray / Neutral if $Q < 0.50$): `AlertTriangle` icon.
    - Composite risk score $R \in [0, 100]$ prominently displayed.
    - Normalized Shannon entropy $H \in [0, 1]$ and confidence score $C = (1 - H) \cdot Q$.
    - Calibrated 5-class horizontal probability distribution bars ($N, S, V, F, Q$) with exact percentages.
  - **"Why" Component Decomposition Panel**:
    - Formula banner: $R = 100 \times [0.60 \times A + 0.25 \times I + 0.15 \times M]$.
    - 3 breakdown cards: Model Severity ($A$), Rhythm Irregularity ($I$), and Morphology ($M$) with weights and underlying clinical signal metrics ($PI$, $CPR$, QRS width, area asymmetry).
  - **Guardrails & Quality Banners**:
    - Signal Quality Panel: $Q \in [0, 1]$, flatline fraction ($f_{\text{flat}}$), clipping fraction ($f_{\text{clip}}$), and noise fraction ($f_{\text{noise}}$).
    - Inconclusive warning banner triggered when $Q < 0.50$.
    - Low-recall warning banner when predicted class has DS2 recall $< 0.20$ (e.g. S, F, Q).
- **TypeScript & Router Integration**:
  - Added `SampleBeat`, `SamplesResponse`, `SignalQualityData`, `WaveformAnalysisData`, `RiskComponentsData`, `RiskData`, `ModelReliabilityData`, `SequenceSummaryData`, and `AnalyzeResponse` in `types.ts`.
  - Wired `CheckHeartbeatView` into `App.tsx` router under `activeView === 'analyze'`.
  - Added mock handlers and navigation tests in `App.test.tsx`.
- **Unit Testing**:
  - Created `CheckHeartbeatView.test.tsx` (7 tests): verifying controls, sample loading, LOW RISK / HIGH RISK badges, "Why" decomposition, low-recall warning, causal $rr_{\text{next}}$ disabling, and inconclusive $Q < 0.50$ guardrail.

## 2. Verification & Test Output
- `pytest tests/`: **29 passed** (original baseline suite).
- `pytest dashboard_web/backend/tests/`: **38 passed** (backend artifacts, inference parity, signal analysis, risk engine).
- `npm test -- --run`: **38 passed across 6 test suites** (`App.test.tsx`, `OverviewView.test.tsx`, `ModelComparisonView.test.tsx`, `OfflineVsCausalView.test.tsx`, `TestPredictionsView.test.tsx`, `CheckHeartbeatView.test.tsx`).
- `npm run build`: Production build cleanly succeeded with 0 errors.
