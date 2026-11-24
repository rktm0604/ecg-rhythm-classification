# Phase 7 Prompt: Offline vs Causal View

## 1. Goal & Context
Implement the third of the 5 Review Dashboard views: **Offline vs Causal View** (`dashboard_web/frontend/src/views/OfflineVsCausalView.tsx`). This view contrasts the primary offline/delayed timeline (Phase 2: window R-90..R+109 with past and future RR) against the causal-at-R timeline (Phase 4: window R-199..R with past RR only).

## 2. Requirements & Domain Rules
1. **Domain Facts (Non-negotiable)**:
   - Phase 2 (offline): window R-90..R+109 inclusive (200 samples); RF uses past AND future RR; DS2 test count = 45,673 beats.
   - Phase 4 (causal-at-R): window R-199..R inclusive (200 samples); RF uses past RR only; DS2 test count = 45,693 beats.
   - Distinct beat sets warning: Because of different window boundaries relative to record edges, Phase 2 and Phase 4 have slightly different beat sets (45,673 vs 45,693 beats, $\Delta = +20$). The view must clearly state that differences are descriptive/observational, not a strictly paired statistical trial on identical samples.
   - Never mix Phase 2 and Phase 4 metrics under one unlabeled number.
2. **Phase 4 Summary Metrics**:
   - RF: Macro-F1 0.3784, Accuracy 94.66%.
   - 1D-CNN: Macro-F1 0.3460, Accuracy 86.82%.
   - Baseline deltas ($\text{Phase 4} - \text{Phase 2}$):
     - RF Macro-F1 delta: $0.3784 - 0.3860 = -0.0076$.
     - CNN Macro-F1 delta: $0.3460 - 0.2855 = +0.0605$.
3. **Per-Class Comparative Performance Table**:
   - Compares RF (Phase 2 vs Phase 4) and CNN (Phase 2 vs Phase 4) across classes N, S, V, F, Q.
   - Shows Precision, Recall, F1-Score, and Support for both phases.
   - Flags changes in minority class detection (e.g. CNN detecting more F beats in Phase 4).
4. **Window Timing & Feature Context Diagram**:
   - Clear visual breakdown of window alignment:
     - Phase 2: R-90 to R+109 (250 ms before R, 303 ms after R; includes QRS, ST, T-wave).
     - Phase 4: R-199 to R (553 ms before R, terminating exactly at R; no post-R waveform or future RR).
5. **Backend Endpoint**:
   - `GET /api/phase4/comparison`: returns `phase4_results` and `comparison` artifacts.
   - Error isolation: If Phase 4 `comparison.json` or `results.json` is missing or malformed, display an error *only* inside this view without breaking other dashboard views.
6. **Design**:
   - Cream palette tokens (`tokens.css`), responsive down to 360px viewport.

## 3. Verification Plan
- Unit tests in `dashboard_web/frontend/src/views/OfflineVsCausalView.test.tsx`:
  - Renders Phase 4 beat count 45,693 and Phase 2 count 45,673 with delta warning.
  - Renders RF Phase 4 metrics (Macro-F1 0.3784) and CNN metrics (Macro-F1 0.3460).
  - Renders Phase 4 minus Phase 2 deltas correctly.
  - Verifies per-class comparison table for all 5 AAMI classes.
  - Verifies window timing diagram and causality explanation.
  - Verifies isolated error display when Phase 4 comparison endpoint fails.
- Frontend Vitest suite pass (`npm test -- --run`).
- Production build verification (`npm run build`).
- Full regression gate across phases 0..7.
