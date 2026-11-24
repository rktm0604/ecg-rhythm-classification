# Phase 8 Prompt: Test Predictions View

## 1. Goal & Context
Implement the fourth of the 5 Review Dashboard views: **Test Predictions View** (`dashboard_web/frontend/src/views/TestPredictionsView.tsx`). This view allows browsing and filtering the 45,673 saved Phase 2 DS2 test beat predictions.

## 2. Requirements & Domain Rules
1. **Interactive Filter Controls**:
   - Model selector: "Random Forest" (default), "1D-CNN", "Majority baseline", "RR-only Logistic Regression".
   - True Class filter: "All Classes" (default), or individual classes N, S, V, F, Q.
   - Record filter: "All Records" (default), or any of the 20 DS2 held-out records (`100, 103, 105, 111, 113, 117, 123, 200, 210, 212, 213, 214, 219, 221, 222, 228, 231, 232, 233, 234`).
   - Outcome filter: "All Results", "Correct Only", "Incorrect Only".
2. **Mandatory Demo & Zero-Match Checks**:
   - Filter `true_class = Q` + `record = All` must return exactly **7 rows**.
   - Adding `record = 100` (`true_class = Q` + `record = 100`) must return exactly **0 rows**.
   - Zero-match state: When zero rows match, filter controls MUST stay rendered, fully active, and responsive so the user can easily clear or adjust filters without getting stuck or needing a page refresh.
3. **Data Display & Pagination**:
   - Columns: Record, Beat Index, True Class, Predicted Class, Match Status (Correct / Incorrect badge).
   - Display total matching count (e.g. "Matching Beats: 7 of 45,673").
   - Maximum display limit: up to 1,000 rows per query with pagination / page size controls.
4. **Backend Endpoint**:
   - `GET /api/phase2/predictions?model={model}&record={record}&true_class={class}&correct={bool}&limit={limit}&offset={offset}`
5. **Design**:
   - Cream palette tokens (`tokens.css`), responsive down to 360px viewport.

## 3. Verification Plan
- Unit tests in `dashboard_web/frontend/src/views/TestPredictionsView.test.tsx`:
  - Renders filter controls (model, true class, record, correct).
  - Verifies Q + All = 7 rows.
  - Verifies Q + Record 100 = 0 rows with active controls intact.
  - Verifies pagination and rows rendering.
  - Verifies switching model updates predicted class column.
- Frontend Vitest suite pass (`npm test -- --run`).
- Production build verification (`npm run build`).
- Full regression gate across phases 0..8.
