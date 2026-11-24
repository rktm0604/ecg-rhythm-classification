# PHASE 3 PROMPT: Inference Service, Input Validation, Calibration, and Parity Verification

## 1. Goal
Implement the core model inference service for the "Check a Heartbeat" analyzer in `dashboard_web/backend/app/inference.py`. Preload all four trained model checkpoints on CPU at startup: Phase 2 Random Forest (`random_forest.joblib`), Phase 2 1D-CNN (`cnn.pt`), Phase 4 Random Forest (`random_forest.joblib`), and Phase 4 1D-CNN (`cnn.pt`). Enforce strict input validation (length=200, finite float32, positive RR intervals, handling missing future RR in Phase 4). Replicate authoritative preprocessing from `pipeline.py` (per-window z-score, 30-point waveform subsampling, feature assembly). Correctly align RF outputs (`['F', 'N', 'Q', 'S', 'V']`) with canonical AAMI class order (`['N', 'S', 'V', 'F', 'Q']`). Implement temperature scaling calibration and normalized entropy computation. Execute parity tests against saved representative beat fixtures from `error_analysis.json`.

## 2. Exact Files to Implement
```
dashboard_web/backend/
├── app/
│   ├── inference.py          # Model preloading, feature builder, probability calibration, entropy
│   └── routers/
│       └── analyze.py        # /api/analyze inference endpoint & input validation schemas
├── reference_stats.json      # Committed temperature scaling and reference distributions
└── tests/
    └── test_inference.py     # Checkpoint loading, input validation, calibration, and parity tests
```

## 3. Mathematical Specifications and Algorithms
1. **Preprocessing Authority (from `pipeline.py`):**
   - Safe per-window z-score:
     $$\hat{w} = \frac{w - \mu}{\sigma + 10^{-8}}$$
   - 30 evenly spaced waveform points:
     $$\text{indices} = \text{round}\left(\text{linspace}(0, 199, 30)\right)$$
2. **Feature Vector Assembly:**
   - **Phase 2 RF (34 features):**
     $$\mathbf{x}_{\text{RF2}} = \left[\text{rr\_prev}, \text{rr\_next}, \frac{\text{rr\_prev}}{\max(\text{rr\_local}, 10^{-8})}, \frac{\text{rr\_next}}{\max(\text{rr\_local}, 10^{-8})}, \hat{w}[\text{indices}]\right]$$
   - **Phase 4 RF (33 features):**
     $$\mathbf{x}_{\text{RF4}} = \left[\text{rr\_prev}, \text{rr\_local}, \frac{\text{rr\_prev}}{\max(\text{rr\_local}, 10^{-8})}, \hat{w}[\text{indices}]\right]$$
   - **CNN (both phases):**
     $$\mathbf{x}_{\text{CNN}} \in \mathbb{R}^{1 \times 1 \times 200} \quad (\text{float32 tensor})$$
3. **Class Order Mapping:**
   - Scikit-learn RF classes: `['F', 'N', 'Q', 'S', 'V']`.
   - Canonical AAMI order: `['N', 'S', 'V', 'F', 'Q']`.
   - RF probability vectors must be reordered such that index 0=N, 1=S, 2=V, 3=F, 4=Q:
     $$p_{\text{canonical}}[i] = p_{\text{RF}}[\text{index of } \text{LABELS}[i] \text{ in } \text{rf.classes\_}]$$
   - PyTorch CNN `checkpoint['labels']` is already `['N', 'S', 'V', 'F', 'Q']`.
4. **Calibration (Temperature Scaling):**
   - Given logits $z$, calibrated probabilities are:
     $$p_c = \frac{\exp(z_c / T)}{\sum_{j} \exp(z_j / T)}$$
   - For RF: pseudo-logits are extracted via $z = \ln(p + 10^{-12})$.
   - Calibration temperature $T = 1.0$ (provisional / identity) loaded from committed `reference_stats.json`.
5. **Normalized Entropy:**
   $$H = -\frac{1}{\ln 5} \sum_{c=1}^{5} p_c \ln(p_c) \quad \text{for } p_c > 0; \quad H \in [0, 1]$$
6. **Input Validation Rules:**
   - Waveform length must be exactly 200 samples.
   - All waveform samples must be finite (no NaN, no Inf).
   - `rr_prev` and `rr_local` must be $> 0$.
   - Phase 2 requires `rr_next > 0`; Phase 4 ignores/omits `rr_next`.
   - Rejection of invalid inputs with plain-language, actionable error messages.

## 4. Acceptance Criteria
1. `InferenceService` loads all 4 checkpoints cleanly once at startup on CPU.
2. Checkpoint refusal: refuse to load model files from external or user-provided paths.
3. Input validation rejects invalid lengths, non-finite values, and negative/zero RR intervals with explicit instructions.
4. Class ordering: RF probability vector is verified to align strictly with `['N', 'S', 'V', 'F', 'Q']`.
5. Temperature scaling and normalized entropy compute accurately.
6. Parity verification: Predictions on representative beat fixtures match expected labels and saved predictions.
7. Full regression gate passes cleanly.

## 5. Verification Steps
1. Execute inference unit tests: `pytest dashboard_web/backend/tests/test_inference.py -v`.
2. Run full regression gate: `pytest tests/ dashboard_web/backend/tests/ -v && cd dashboard_web/frontend && npm test && npm run build`.
3. Output `docs/phases/PHASE_3_REPORT.md`.
