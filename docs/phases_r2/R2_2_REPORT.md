# Phase R2-2 Report: Review Views Refinement & Prediction Analytics

## 1. Executive Summary
Phase R2-2 refines the analytical review views across the web application, addressing:
- **CR-01 (Test Predictions Accuracy Scope & CSV Streaming Export)**: Accuracy is now computed server-side across all matching beats (`matching_accuracy`, `matching_correct_count`, `matching_accuracy_pct`) rather than display-capped rows. Added sort controls (`record`, `beat_index`, `correct`), display cap indicator ("Showing first 1,000 of N matching beats"), and streaming full-dataset CSV download endpoint (`/api/phase2/predictions/export`).
- **CR-12 (Dataset Reconciliation & Partition Text Alignment)**: Reconciled all dataset counts across `OverviewView` and `MethodLimitationsView` to exactly 43 evaluated records ($18 \text{ fit} + 5 \text{ val} + 20 \text{ test}$). Standardized citation to *"patient-independent DS1/DS2-style split adapted from de Chazal et al. (2004)"* and documented true exclusion reasons (paced: 102, 104, 107, 217; subject overlap: 202).
- **CR-14 (Offline vs Causal Delta Presentation)**: Replaced percentage-point chips and directional arrows with neutral signed metric units (`Delta macro-F1 -0.0075` for RF and `+0.0604` for 1D-CNN) using `delta-badge delta-neutral` styling. Added standing domain note regarding sample size discrepancy (45,673 vs 45,693 beats) caused by window boundary definitions.
- **CR-16 (Method Page Facts Synchronization)**: Verified all technical parameters (200 samples, 555.6 ms, causal latency 0.0 ms vs offline 302.8 ms) against `pipeline_facts.json`.
- **CR-17 (Confusion Matrix Usability & Normalization)**: Added raw count vs row-normalized recall (%) display toggle, prominent percentage recall display in normalized mode, and interactive cell hover tooltips with true vs predicted counts and percentages.

---

## 2. Modified Files
1. **Backend**:
   - `dashboard_web/backend/app/schemas.py`: Extended `PredictionsResponse` with `matching_accuracy`, `matching_accuracy_pct`, `matching_correct_count`, `sort_by`, `sort_order`.
   - `dashboard_web/backend/app/artifacts.py`: Added server-side accuracy calculation over `matching_indices`, multi-field sorting, and `stream_predictions_csv`.
   - `dashboard_web/backend/app/routers/phase2.py`: Added sorting query parameters and `GET /api/phase2/predictions/export` streaming CSV endpoint.
   - `dashboard_web/backend/tests/test_predictions_analytics.py`: 6 tests verifying server-side accuracy (94.44% on RF, 0.00% on Q), pagination independence, sorting, and CSV streaming.
   - `dashboard_web/backend/tests/test_cr_reproductions.py`: Updated `test_reproduce_cr01_prediction_accuracy_display_limit` to assert resolved server-side accuracy.
2. **Frontend**:
   - `dashboard_web/frontend/src/types.ts`: Added matching accuracy and sorting fields to `PredictionsResponse`.
   - `dashboard_web/frontend/src/views/TestPredictionsView.tsx`: Rendered dynamic server-side accuracy string, capped row indicator, sort controls, and full CSV export button.
   - `dashboard_web/frontend/src/views/TestPredictionsView.test.tsx`: 6 tests verifying accurate metric rendering and sort interactions.
   - `dashboard_web/frontend/src/views/OfflineVsCausalView.tsx`: Neutral signed metric formatting, removal of `TrendingUp`/`TrendingDown` icons, updated standing note.
   - `dashboard_web/frontend/src/views/OfflineVsCausalView.test.tsx`: Verified signed metric delta badges and sample population warning.
   - `dashboard_web/frontend/src/views/ModelComparisonView.tsx`: Confusion matrix mode toggle (`Raw Counts` vs `Row-Normalized Recall (%)`), cell recall rendering, cell hover tooltips.
   - `dashboard_web/frontend/src/views/ModelComparisonView.css`: Added styles for `.matrix-mode-toggle` and `.matrix-toggle-btn`.
   - `dashboard_web/frontend/src/views/ModelComparisonView.test.tsx`: Verified matrix mode toggle and normalized view rendering.
   - `dashboard_web/frontend/src/views/OverviewView.tsx`: Standardized de Chazal partition text.

---

## 3. Verification Criteria & Results

| Criterion | Target / Requirement | Observed Output | Status |
|---|---|---|---|
| **CR-01 RF Accuracy** | Full DS2 test set (45,673 beats) | `matching_accuracy`: 94.44% (43,134 / 45,673) | **PASS** |
| **CR-01 Q Accuracy** | Full Q subset (7 beats) | `matching_accuracy`: 0.00% (0 / 7) | **PASS** |
| **CR-01 Display Limit Independence** | Changing `limit` (10, 100, 1000) | `matching_accuracy` invariant at 94.44% | **PASS** |
| **CR-01 CSV Streaming** | `/api/phase2/predictions/export` | Valid streaming CSV with correct headers and row counts | **PASS** |
| **CR-12 Partition Documentation** | 43 records ($18+5+20$), 0 reference to "204" | Fully consistent across Overview & Method views | **PASS** |
| **CR-14 Neutral Deltas** | Signed metrics without arrows | `Delta macro-F1 -0.0075` (RF) / `+0.0604` (CNN) | **PASS** |
| **CR-17 Matrix Normalization** | Toggle between raw counts and row % | Seamless toggle, recall % prominently displayed | **PASS** |

---

## 4. Regression Gate Summary

| Gate | Command | Result | Details |
|---|---|---|---|
| **Gate 1: ML Baseline** | `pytest tests/` | **PASS** | 29/29 tests passed (0 failures) |
| **Gate 2: Backend API** | `pytest dashboard_web/backend/tests/` | **PASS** | 61/61 tests passed (0 failures) |
| **Gate 3: Frontend Unit** | `npm --prefix dashboard_web/frontend test -- --run` | **PASS** | 57/57 tests passed across 9 suites |
| **Gate 4: Production Build** | `npm --prefix dashboard_web/frontend run build` | **PASS** | TypeScript check clean, Vite production bundle generated |
