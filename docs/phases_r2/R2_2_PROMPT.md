# Phase R2-2 Prompt: Review Views Refinement & Prediction Analytics

## 1. Goal & Context
Phase R2-2 addresses five change requests across the application's analytical review views:
- **CR-01 (Test Predictions Accuracy Scope & CSV Export)**:
  - Backend must calculate accuracy (`matching_accuracy`, `matching_correct_count`, `matching_accuracy_pct`) server-side across ALL matching beats, never on the display-capped rows.
  - Display label: *"Accuracy over N matching beats"*.
  - Visible note: *"Showing first 1,000 of N"*.
  - Sorting controls: sort by `record`, `beat_index`, or `correct` (default: `record` ascending, then `beat_index`).
  - Full CSV export endpoint: `GET /api/phase2/predictions/export` streaming the full match set as downloadable CSV.
  - Acceptance tests:
    - RF, all classes, all records: exactly 94.44% accuracy over 45,673 beats (computed dynamically).
    - Q class, all records: 7 matching beats, 0.00% accuracy (0 / 7).
    - Q class, record 100: 0 rows, controls remain interactive.
    - Changing display pagination limit never alters the reported matching accuracy.
- **CR-12 (Dataset Reconciliation & Partition Text Alignment)**:
  - Verify all text across `OverviewView` and `MethodLimitationsView` consistently reflects 43 evaluated records ($18 \text{ fit} + 5 \text{ val} + 20 \text{ test}$).
  - True exclusions: 4 paced records (`102, 104, 107, 217`) and 1 subject overlap record (`202`).
  - Standardized citation: *"patient-independent DS1/DS2-style split adapted from de Chazal et al. (2004)"*.
- **CR-14 (Offline vs Causal Delta Presentation)**:
  - Replace percentage-point chips and green/red directional trend arrows with neutral metric units (e.g. *"Delta macro-F1 -0.0076"* for RF, *"+0.0604"* for 1D-CNN).
  - Add standing descriptive comparison notice clarifying that offline `[R-90..R+109]` and causal `[R-199..R]` windows evaluate slightly different beat counts (45,673 vs 45,693, +19 N, +1 S) due to boundary constraints.
- **CR-16 (Method Page Facts Synchronization)**:
  - Verify all window ranges, delays, and dataset sizes on `MethodLimitationsView` match `pipeline_facts.json`.
- **CR-17 (Confusion Matrix Enhancement)**:
  - Add raw count vs row-normalized percentage toggle on `ModelComparisonView`.
  - Add hover tooltips detailing True Class, Predicted Class, absolute count, and class recall percentage.

---

## 2. Prescriptive Technical Requirements

### A. Backend Updates (`artifacts.py`, `schemas.py`, `routers/phase2.py`)
1. In `schemas.py`, extend `PredictionsResponse`:
   ```python
   matching_accuracy: float = Field(..., description="Accuracy computed across all matching rows")
   matching_accuracy_pct: float = Field(..., description="Accuracy percentage across all matching rows")
   matching_correct_count: int = Field(..., description="Total correct predictions across all matching rows")
   sort_by: str = Field(default="record", description="Current sort field")
   sort_order: str = Field(default="asc", description="Sort direction")
   ```
2. In `artifacts.py` (`get_predictions`):
   - Compute `matching_correct = int(np.sum(y_test[matching_indices] == pred[matching_indices]))`.
   - Compute `matching_accuracy = float(matching_correct / total_matching) if total_matching > 0 else 0.0`.
   - Implement sorting over `matching_indices` by `sort_by` (`record`, `beat_index`, `correct`) and `sort_order` (`asc`, `desc`).
3. Add CSV export endpoint in `routers/phase2.py`:
   - `GET /api/phase2/predictions/export?model=...&true_class=...&record=...&sort_by=...&sort_order=...`
   - Returns `StreamingResponse` (media_type `text/csv`) with header `Content-Disposition: attachment; filename="predictions_..."`.
   - Streams CSV header: `record,beat_index,true_class,predicted_class,correct`.

### B. Frontend Updates (`TestPredictionsView.tsx`, `OfflineVsCausalView.tsx`, `ModelComparisonView.tsx`)
1. **`TestPredictionsView.tsx`**:
   - Render accuracy from `data.matching_accuracy_pct` and `data.matching_correct_count`.
   - Display: *"Accuracy over {totalMatching.toLocaleString()} matching beats: {data.matching_accuracy_pct.toFixed(2)}% ({data.matching_correct_count.toLocaleString()} / {totalMatching.toLocaleString()})"*.
   - Add note when capped: *"Showing first {allRows.length.toLocaleString()} of {totalMatching.toLocaleString()} matching beats"*.
   - Add Sort Dropdown (`Record`, `Beat Index`, `Correctness`) and Sort Direction button.
   - Add "Download all matching rows (CSV)" button linking to `/api/phase2/predictions/export?...`.
2. **`OfflineVsCausalView.tsx`**:
   - Delta chips formatted as signed metric units: `"Delta macro-F1: {signed_delta}"` in neutral slate gray (`var(--color-text-muted)` or subtle neutral pill), with no directional trend arrows.
   - Standing note: *"Descriptive comparison on different beat sets (45,673 offline vs 45,693 causal beats due to window edge boundaries)."*
3. **`ModelComparisonView.tsx`**:
   - Add View Mode toggle for Confusion Matrix: `[Raw Counts]` vs `[Row-Normalized Recall (%)]`.
   - Render cell values according to the active mode while preserving detailed tooltips on hover.

---

## 3. Verification Criteria & Commands
1. `pytest dashboard_web/backend/tests/`:
   - All tests pass, including server-side accuracy verification across full dataset.
2. `npm --prefix dashboard_web/frontend test -- --run`:
   - All vitest tests pass, covering `TestPredictionsView`, `OfflineVsCausalView`, and `ModelComparisonView`.
3. `npm --prefix dashboard_web/frontend run build`:
   - Production bundle compiles with zero TypeScript errors.
