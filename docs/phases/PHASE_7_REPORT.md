# Phase 7 Report: Offline vs Causal View

**Phase:** Phase 7: Offline vs Causal View  
**Date:** 2026-11-25  
**Author:** Lead Engineer  
**Status:** Verification Passed, Gate Cleared  

---

## 1. Executive Summary & Deliverables

Phase 7 implemented the third view of the Review Dashboard: the **Offline vs Causal View** (`dashboard_web/frontend/src/views/OfflineVsCausalView.tsx` and `OfflineVsCausalView.css`). This view connects to `GET /api/phase4/comparison` and provides a comprehensive contrast between the primary offline/delayed timeline (Phase 2: R-90..R+109 with bidirectional RR) and the real-time causal timeline (Phase 4: R-199..R with past RR only).

### Deliverables:
1. **`dashboard_web/frontend/src/views/OfflineVsCausalView.tsx`**:
   - Header with accessible `h2` title ("Offline vs Causal"), subtitle, and timeline pill.
   - **Distinct Beat Sets Notice**:
     - Prominent callout highlighting that Phase 2 contains 45,673 test beats while Phase 4 contains 45,693 test beats ($\Delta = +20$ beats: +19 N, +1 S) due to boundary window offsets.
     - Clarifies that metrics differences represent descriptive engineering comparisons between two operational paradigms, not a strictly paired statistical trial on identical samples.
   - **Visual Window Timing Diagram**:
     - Visualizes window alignment relative to the annotated R-peak:
       - Phase 2: $R-90 \dots R+109$ samples (555.6 ms, 302.8 ms delay after R-peak, includes QRS + ST + T-wave, bidirectional RR context).
       - Phase 4: $R-199 \dots R$ samples (555.6 ms, 0.0 ms delay, ends immediately at R-peak, past RR only).
   - **4 Delta Summary Cards**:
     - **Random Forest:** Phase 4 Macro-F1 `0.3784` (Phase 2: `0.3860`, $\Delta = -0.75\%$), Accuracy `93.26%` (Phase 2: `94.44%`, $\Delta = -1.18\%$).
     - **1D-CNN:** Phase 4 Macro-F1 `0.3460` (Phase 2: `0.2855`, $\Delta = +6.05\%$), Accuracy `80.88%` (Phase 2: `73.35%`, $\Delta = +7.53\%$).
     - **RR-only Logistic Regression:** Phase 4 Macro-F1 `0.1638` (Phase 2: `0.2588`, $\Delta = -9.50\%$), Accuracy `21.48%` (Phase 2: `46.70%`, $\Delta = -25.23\%$), demonstrating that RR-only linear classification collapses without compensatory pause context.
     - **Population Difference:** $+20$ test beats (45,673 vs 45,693).
   - **Per-Class Comparative Performance Table**:
     - Interactive model selector: Random Forest, 1D-CNN, RR-only, Majority.
     - Displays Phase 2 Support, Phase 4 Support, Phase 2 F1, Phase 4 F1, $\Delta$ F1, Phase 2 Recall, Phase 4 Recall, $\Delta$ Recall across all 5 AAMI classes (N, S, V, F, Q).
     - Color-coded delta badges (green/teal for improvement, amber/rust for decrease).
   - **Isolated Error Boundary**:
     - If Phase 4 comparison artifacts are missing or corrupt, an isolated warning is rendered inside the view with a retry action, keeping all other dashboard views fully functional.
2. **`dashboard_web/frontend/src/views/OfflineVsCausalView.css`**:
   - Responsive styling adhering strictly to Cream design tokens (`tokens.css`).
3. **`dashboard_web/frontend/src/types.ts`**:
   - Added `Phase4PerClassComparison`, `Phase4ModelComparison`, and `Phase4ComparisonData`.
4. **`dashboard_web/frontend/src/App.tsx`**:
   - Integrated `OfflineVsCausalView` into the primary view switcher.
5. **Unit Tests (`OfflineVsCausalView.test.tsx`)**:
   - 6 dedicated unit tests verifying timeline specs, population delta warning, model card metrics, per-class comparative tables, model toggling, and isolated error states.

---

## 2. Verification Against Mandatory Demo Checks

| Benchmark / Check | Requirement | Verified in View | Status |
|---|---|---|---|
| Phase 4 Test Count | Exactly 45,693 beats | Displayed: 45,693 beats | PASSED |
| Population Delta | $\Delta = +20$ beats (+19 N, +1 S) | Displayed with descriptive notice | PASSED |
| Phase 4 RF Macro-F1 | 0.3784 (Phase 2: 0.3860) | Displayed: 0.3784 (Delta: -0.0076) | PASSED |
| Phase 4 CNN Macro-F1 | 0.3460 (Phase 2: 0.2855) | Displayed: 0.3460 (Delta: +0.0605) | PASSED |
| CNN S-Class Jump | S recall +36.8% (0.054 -> 0.422) | Verified in per-class table | PASSED |
| Latency Difference | Phase 2: 302.8 ms; Phase 4: 0.0 ms | Displayed in timeline diagram | PASSED |
| Isolated Error Handling | Phase 4 error does not crash other views | Verified via error boundary test | PASSED |

---

## 3. Full Regression Gate Results

```bash
pytest tests/ && pytest dashboard_web/backend/tests/ && npm --prefix dashboard_web/frontend test -- --run && npm --prefix dashboard_web/frontend run build
```

1. **Original Baseline Tests (`pytest tests/`):** 29 passed (34 subtests).
2. **Backend Unit Tests (`pytest dashboard_web/backend/tests/`):** 38 passed.
3. **Frontend Vitest Tests (`npm test -- --run`):** 25 passed across 4 test suites (`App.test.tsx`, `OverviewView.test.tsx`, `ModelComparisonView.test.tsx`, `OfflineVsCausalView.test.tsx`).
4. **Frontend TypeScript & Vite Build (`npm run build`):** Built cleanly in 1.58s.
