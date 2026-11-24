# Phase 6 Report: Model Comparison View

**Phase:** Phase 6: Model Comparison View  
**Date:** 2026-11-25  
**Author:** Lead Engineer  
**Status:** Verification Passed, Gate Cleared  

---

## 1. Executive Summary & Deliverables

Phase 6 implemented the second view of the Review Dashboard: the **Model Comparison View** (`dashboard_web/frontend/src/views/ModelComparisonView.tsx` and `ModelComparisonView.css`). The view connects to `GET /api/phase2/models` and `GET /api/phase2/models/{model_name}`, rendering side-by-side performance comparisons across splits and providing interactive drill-downs into per-class metrics and confusion matrices.

### Deliverables:
1. **`dashboard_web/frontend/src/views/ModelComparisonView.tsx`**:
   - Header with accessible `h2` title ("Model Comparison"), subtitle, and timeline indicator.
   - **Dual-Split Overview Table**:
     - Lists Random Forest, 1D-CNN, Majority baseline, and RR-only Logistic Regression.
     - Displays DS1 Validation Macro-F1 & Accuracy alongside DS2 Held-out Test Macro-F1 & Accuracy.
     - Computes and displays the generalization gap $\Delta = \text{Test F1} - \text{Val F1}$.
     - Adheres strictly to the protocol note: model selection frozen on DS1 validation; DS2 evaluated only once.
   - **Interactive Model Detail Selector**:
     - Tabs for switching models: Random Forest (default), 1D-CNN, Majority baseline, RR-only.
     - Split toggle buttons: DS2 Final Test (Held-Out) vs DS1 Validation.
   - **5-Class Performance Table**:
     - Classes strictly in canonical order: N, S, V, F, Q, plus Macro Average.
     - Columns: Class, Precision, Recall, F1-Score, Support.
     - Automatic warning tags for classes with low recall ($<0.05$), such as F and Q.
   - **Interactive 5×5 Confusion Matrix**:
     - Strictly labeled axes: Horizontal axis **Predicted class** (columns N, S, V, F, Q); Vertical axis **True class** (rows N, S, V, F, Q).
     - Heatmap styling using Cream palette (diagonal correct predictions highlighted in teal; off-diagonal errors highlighted in amber/rust).
     - Interactive cell hover: updates status box showing exact count, row percentage ($Count / RowTotal$), and prediction correctness.
   - **Evaluation Limitation Callouts**:
     - Visible callouts reminding users of minority class zero-recall limitations on DS2.
2. **`dashboard_web/frontend/src/views/ModelComparisonView.css`**:
   - Styled strictly with Cream tokens (`tokens.css`), responsive down to 360px viewports.
3. **`dashboard_web/frontend/src/types.ts`**:
   - Added interfaces `ModelComparisonItem`, `ModelComparisonListResponse`, `ClassReportDetail`, `ModelDetailMetrics`, and `ModelDetailResponse`.
4. **`dashboard_web/frontend/src/App.tsx`**:
   - Integrated `ModelComparisonView` into view router.
5. **Unit Tests (`ModelComparisonView.test.tsx`)**:
   - 7 unit tests verifying table rendering, model tab switching, split toggling, confusion matrix axis labels, cell hover tooltips, and error handling.

---

## 2. Verification Against Mandatory Demo Checks

| Benchmark / Requirement | Expected | Verified in View | Status |
|---|---|---|---|
| Dual-Split Table | DS1 Val vs DS2 Test for all 4 models | All 4 models displayed across both splits | PASSED |
| RF DS2 Test Macro-F1 & Acc | Macro-F1 0.3860, Acc 94.44% | Displayed: 0.3860, 94.44% | PASSED |
| 1D-CNN DS2 Test Macro-F1 & Acc | Macro-F1 0.2855, Acc 73.35% | Displayed: 0.2855, 73.35% | PASSED |
| RF Confusion Matrix Diagonal | N: 40,143, S: 103, V: 2,888, F: 0, Q: 0 | Exact cell values verified in matrix | PASSED |
| CNN Confusion Matrix Diagonal | N: 30,734, S: 96, V: 2,647, F: 24, Q: 0 | Exact cell values verified in matrix | PASSED |
| Matrix Axes Labeling | Vertical: "True class", Horizontal: "Predicted class" | Strictly rendered with axes labels | PASSED |
| Canonical Class Order | N, S, V, F, Q | Strict order in both table and matrix | PASSED |
| Interactive Switching | Changing model updates matrix and table | Clicking 1D-CNN fetches and updates view | PASSED |

---

## 3. Full Regression Gate Results

```bash
pytest tests/ && pytest dashboard_web/backend/tests/ && npm --prefix dashboard_web/frontend test -- --run && npm --prefix dashboard_web/frontend run build
```

1. **Original Baseline Tests (`pytest tests/`):** 29 passed (34 subtests).
2. **Backend Unit Tests (`pytest dashboard_web/backend/tests/`):** 38 passed.
3. **Frontend Vitest Tests (`npm test -- --run`):** 19 passed across 3 test suites (`App.test.tsx`, `OverviewView.test.tsx`, `ModelComparisonView.test.tsx`).
4. **Frontend TypeScript & Vite Build (`npm run build`):** Built cleanly in 1.89s.
