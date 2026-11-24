# PHASE 2 PROMPT: Artifact Loader, Validation, API, Error Model

## 1. Goal
Implement a robust, production-grade artifact loading, validation, and REST API layer in the FastAPI backend (`dashboard_web/backend/`). Ensure all saved experimental artifacts from Phase 2 (`results.json`, `experiment_config.json`, `predictions.npz`) and Phase 4 (`results.json`, `comparison.json`, `predictions.npz`) are parsed, validated for schema integrity and row alignment, and exposed via clean typed REST endpoints. Provide machine-readable typed error models with standard HTTP status codes. Provide committed sample beat fixtures in `dashboard_web/backend/sample_beats.json` sourced from verified error analysis artifacts.

## 2. Exact Files to Implement
```
dashboard_web/backend/
├── app/
│   ├── errors.py          # Machine-readable error model & exception handlers
│   ├── schemas.py         # Pydantic v2 data models for summaries, models, comparison, predictions, samples
│   ├── artifacts.py       # ArtifactStore singleton with schema validation & alignment verification
│   └── routers/
│       ├── __init__.py
│       ├── phase2.py      # /api/phase2/summary, /api/phase2/models, /api/phase2/models/{model}, /api/phase2/predictions
│       ├── phase4.py      # /api/phase4/comparison
│       └── samples.py     # /api/samples
├── sample_beats.json      # Committed sample beat fixtures with waveforms from error_analysis.json
└── tests/
    ├── test_artifacts.py  # Unit tests for artifact loading, validation, and error traps
    └── test_api.py        # Comprehensive endpoint tests verifying Section 3 numbers and error handling
```

## 3. Data Structures and Validation Rules
1. **Row Alignment and Dimension Checks:**
   - Phase 2 DS2 test arrays must have exact length **45,673**:
     - `y_test`: shape `(45673,)`
     - `record_test`: shape `(45673,)`
     - `beat_number_test`: shape `(45673,)`
     - `pred_rf`: shape `(45673,)`
     - `pred_cnn`: shape `(45673,)`
     - `pred_majority`: shape `(45673,)`
     - `pred_rr`: shape `(45673,)`
     - `proba_rf`: shape `(45673, 5)`
     - `proba_cnn`: shape `(45673, 5)`
   - Phase 2 DS1 validation arrays must have exact length **11,731**:
     - `y_validation`: shape `(11731,)`
     - `record_validation`: shape `(11731,)`
     - `pred_rf_validation`: shape `(11731,)`
     - `pred_cnn_validation`: shape `(11731,)`
   - Phase 4 DS2 test arrays must have exact length **45,693**:
     - `y_test`: shape `(45693,)`
     - `record_test`: shape `(45693,)`
     - `beat_number_test`: shape `(45693,)`
     - `pred_rf`: shape `(45693,)`
     - `pred_cnn`: shape `(45693,)`
2. **Schema & Label Verification:**
   - Canonical class labels must strictly be `['N', 'S', 'V', 'F', 'Q']`.
   - RF model probability ordering trap: verify that `proba_rf` is documented and mapped when translating to canonical class probabilities.
   - Record split verification:
     - Fit records: 18 records
     - Validation records: 5 records
     - Test records: 20 records (disjoint from fit & validation)
     - Excluded subject records: `['202']`
3. **Error Model:**
   - Structured JSON response:
     ```json
     {
       "error": {
         "code": "ERROR_CODE_STRING",
         "message": "Human readable description",
         "details": {}
       }
     }
     ```
   - Standard Error Codes:
     - `PHASE2_ARTIFACTS_NOT_FOUND` (HTTP 503)
     - `PHASE4_COMPARISON_NOT_FOUND` (HTTP 404/503)
     - `MODEL_NOT_FOUND` (HTTP 404)
     - `INVALID_FILTER_PARAMETER` (HTTP 422)
     - `ARTIFACT_SCHEMA_ERROR` (HTTP 500)
4. **Endpoint Behavior & Contracts:**
   - `GET /api/phase2/summary`:
     - Returns: `total_test_beats` (45673), `models` summary (macro_f1, accuracy for RF and CNN), `split_records` (fit: 18, val: 5, test: 20), `class_counts` across splits, `minority_warnings` (Q missed 7/7, RF F missed 387/387).
   - `GET /api/phase2/models`:
     - Returns available model names and table comparing DS1 validation vs DS2 test macro_f1 and accuracy.
   - `GET /api/phase2/models/{model}`:
     - Returns validation and test metrics, per-class table (`precision`, `recall`, `f1`, `support`), and 5x5 confusion matrix.
   - `GET /api/phase4/comparison`:
     - Returns standalone Phase 4 metrics and `comparison.json` data (delta macro_f1, delta accuracy, per-class deltas and supports).
     - If `comparison.json` is missing or corrupted, returns error specific to View 3 without taking down the entire service.
   - `GET /api/phase2/predictions`:
     - Query parameters: `model` (default "Random Forest"), `true_class` (optional), `record` (optional), `limit` (max 1000), `offset` (default 0).
     - Returns: `total_matching`, `total_test_beats` (45673), `available_records` (sorted 20 IDs), `available_classes` (5 classes), and paginated rows.
   - `GET /api/samples`:
     - Returns sample normal beat (`True: N`, record 213, beat 595) and sample abnormal beats (`True: S`, `True: V`, `True: F`, `True: Q`) with 200-sample normalized waveforms and timing intervals.

## 4. Acceptance Criteria
1. `ArtifactStore` loads artifacts once and validates all array shapes and row alignments.
2. All endpoints (`/api/phase2/summary`, `/api/phase2/models`, `/api/phase2/models/{model}`, `/api/phase4/comparison`, `/api/phase2/predictions`, `/api/samples`) return valid schemas matching Pydantic models.
3. Every numeric benchmark from Section 3 is strictly matched:
   - Phase 2 DS2 total beats: 45,673. RF macro_f1: 0.3860, acc: 94.44%; CNN macro_f1: 0.2855, acc: 73.35%.
   - Phase 4 DS2 total beats: 45,693. RF macro_f1: 0.3784; CNN macro_f1: 0.3460.
   - Minority classes: both models recall 0.0 on Q; RF recall 0.0 on F.
   - Prediction query filter: true class Q + all records = 7; true class Q + record 100 = 0.
4. Typed error handling is integrated and tested with custom exception handlers.
5. Missing Phase 4 comparison is isolated and does not break Phase 2 endpoints.
6. All backend tests pass with zero regressions against existing ML tests and frontend tests.

## 5. Verification Steps
1. Run backend unit tests: `pytest dashboard_web/backend/tests/ -v`.
2. Run full regression gate: `pytest tests/ dashboard_web/backend/tests/ -v && cd dashboard_web/frontend && npm test && npm run build`.
3. Verify test outputs and compile `docs/phases/PHASE_2_REPORT.md`.
