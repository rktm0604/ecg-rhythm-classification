# Phase 6 Prompt: Model Comparison View

## 1. Goal & Context
Implement the second of the 5 Review Dashboard views: **Model Comparison View** (`dashboard_web/frontend/src/views/ModelComparisonView.tsx`). This view provides side-by-side performance comparison of all trained models (Random Forest, 1D-CNN, Majority class baseline, RR-only logistic regression) across DS1 validation and DS2 held-out test sets.

## 2. Requirements & Domain Rules
1. **Dual-Split Model Comparison Table**:
   - Compares models across DS1 validation and DS2 final test splits.
   - Metrics: Macro-F1 and Accuracy for each model.
   - Shows validation-to-test generalization gap / drop.
2. **Interactive Model Detail Selector**:
   - Allows selecting one model at a time (defaults to "Random Forest").
   - Updates the detailed 5-class performance table and confusion matrix dynamically.
3. **5-Class Performance Table**:
   - Classes strictly ordered: N, S, V, F, Q, plus Macro Average.
   - Columns: Class, Precision, Recall, F1-Score, Support.
   - Split toggle: View DS1 Validation vs DS2 Test metrics.
   - Highlights minority class recall limitations (e.g., F recall 0.00 and Q recall 0.00 for RF in DS2).
4. **Interactive 5×5 Confusion Matrix**:
   - Axes labelled strictly:
     - Vertical / Rows: **True class**
     - Horizontal / Columns: **Predicted class**
   - Classes: N, S, V, F, Q.
   - Heatmap color intensity mapped to counts.
   - Tooltip or cell hover showing true class, predicted class, count, and row percentage.
5. **Backend Endpoints**:
   - `GET /api/phase2/models`: list of model comparison overview rows.
   - `GET /api/phase2/models/{model_name}`: detailed report and confusion matrix.
6. **Design**:
   - Cream palette tokens (`--color-bg`, `--color-surface`, `--color-border`, etc.).
   - Accessible, high contrast (WCAG AA).
   - Responsive design down to 360px viewport.

## 3. Verification Plan
- Unit tests in `dashboard_web/frontend/src/views/ModelComparisonView.test.tsx`:
  - Renders dual-split comparison table.
  - Renders model selector (RF, 1D-CNN, Majority, RR-only).
  - Verifies 5-class table columns and canonical class ordering (N, S, V, F, Q).
  - Verifies confusion matrix rendering with axes "True class" and "Predicted class".
  - Verifies switching selected model updates the matrix and table.
- Frontend Vitest suite pass (`npm test -- --run`).
- Production build verification (`npm run build`).
- Full regression gate across phases 0..6.
