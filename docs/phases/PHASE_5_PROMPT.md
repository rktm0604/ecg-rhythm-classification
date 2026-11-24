# Phase 5 Prompt: Overview View

## 1. Goal & Context
Implement the first of the 5 Review Dashboard views: **Overview View** (`dashboard_web/frontend/src/views/OverviewView.tsx`). This view presents high-level evaluation numbers and context for the ECG rhythm classification experiment.

## 2. Requirements & Domain Rules
1. **Total Test Beats**: Exactly 45,673 test beats for Phase 2 DS2.
2. **Model Summary Cards**:
   - Random Forest: Macro-F1 0.3860, Accuracy 94.44%.
   - 1D-CNN: Macro-F1 0.2855, Accuracy 73.35%.
   - Mandatory rule: Wherever RF accuracy (94.44%) appears, RF Macro-F1 (0.3860) and minority class zero-recall (0.00 recall on F and Q) MUST be visibly placed adjacent so the user is never misled by high accuracy on an imbalanced dataset.
3. **Split Sizes & Protocol**:
   - DS1 Fit records: 18 records.
   - DS1 Validation records: 5 records.
   - DS2 Held-out Test records: 20 records.
4. **Class Distributions Chart**:
   - 5 AAMI classes in exact canonical order: N, S, V, F, Q.
   - Display class counts across splits (fit, validation, test) using Recharts BarChart styled with Cream tokens.
5. **Prominent Minority Class Callout**:
   - Highlight the extreme imbalance in DS2 (F support 387, Q support 7).
   - Display alert box with clear warning: Both models achieved 0.00 recall on Q; Random Forest achieved 0.00 recall on F.
6. **Data Source**: Fetches from backend endpoint `/api/phase2/summary`.
7. **Design**: Cream palette (`#FAF3E0` background, `#FFFBF0` surface, `#1F5F5B` primary, `#B5532F` accent). Responsive down to 360px mobile viewport.

## 3. Verification Plan
- Unit test in `dashboard_web/frontend/src/views/OverviewView.test.tsx`:
  - Renders test beat count 45,673.
  - Renders RF macro-F1 (0.3860) and accuracy (94.44%).
  - Renders CNN macro-F1 (0.2855) and accuracy (73.35%).
  - Renders minority class warning banner.
  - Renders split breakdown (18, 5, 20 records).
- Vitest test suite pass.
- Production Vite build verification (`npm run build`).
- Full regression suite pass across phases 0..5.
