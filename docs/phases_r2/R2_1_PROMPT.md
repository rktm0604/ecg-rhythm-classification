# Phase R2-1 Prompt: Foundational Utilities, Typography, and Quality Infrastructure

## 1. Goal & Context
Phase R2-1 implements the foundational utilities, text formatting standards, centralized data schemas, and quality guardrails required by Revision 2:
- **CR-04**: Elimination of raw LaTeX delimiters (`$`, `\`) in favor of semantic typography and clean plain-text/HTML math.
- **CR-05**: Elimination of missing spaces in prose (e.g., `achieved0.00`, `matchingpipeline.py`) backed by an automated DOM text linter.
- **CR-13**: Standardized percentage formatting utility `formatPercent(value, context)` providing consistent decimal precision across all views.
- **CR-15**: Single-source AAMI class metadata (`class_info.json`) generated from `pipeline.py` constants and renaming class N to "Normal and related (N)".
- **CR-16**: Centralized pipeline facts (`pipeline_facts.json`) fixing window definitions (causal `[R-199..R]` vs offline `[R-90..R+109]`).
- **CR-19**: Non-diagnostic clinical terminology enforcement and persistent screening disclaimers.
- **CR-20**: Per-view React Error Boundaries and accessible screen-reader (`aria-live`) notification zones.
- **CR-22**: Print media stylesheet (`@media print`) for clean reporting and document export.

---

## 2. Prescriptive Implementation Plan

### A. Formatters Utility (`dashboard_web/frontend/src/utils/formatters.ts`)
Create `formatters.ts` providing:
1. `formatPercent(value: number, context: 'share' | 'accuracy' | 'delta' = 'accuracy'): string`:
   - For `context === 'share'`:
     - If `value > 0` and `value < 0.1`: output with 3 decimal places (e.g. `0.015%`).
     - Otherwise: output with 2 decimal places (e.g. `88.24%`).
   - For `context === 'accuracy'`:
     - Output with 2 decimal places (e.g. `94.44%`, `0.00%`).
   - For `context === 'delta'`:
     - Signed representation in percentage points with 2 decimal places (e.g. `+6.04%`, `-0.75%`).
2. `formatMetric(value: number, decimals: number = 4): string`:
   - Returns fixed decimals (e.g. `0.3860`).
3. `formatSignedMetric(value: number, decimals: number = 4): string`:
   - Returns signed metric value (e.g. `+0.0076`, `-0.0076`).

Unit test in `dashboard_web/frontend/src/utils/formatters.test.ts`.

### B. Single Source Metadata Generators
1. **`dashboard_web/backend/class_info.json` & `dashboard_web/frontend/src/data/class_info.json`**:
   Generated script extracting AAMI mapping from `pipeline.py`:
   - `N`: "Normal and related (N)" (symbols: N, L, R, e, j)
   - `S`: "Supraventricular ectopic (S)" (symbols: A, a, J, S)
   - `V`: "Ventricular ectopic (V)" (symbols: V, E)
   - `F`: "Fusion of ventricular and normal (F)" (symbols: F)
   - `Q`: "Unknown or unclassifiable (Q)" (symbols: /, f, Q)
2. **`dashboard_web/backend/pipeline_facts.json` & `dashboard_web/frontend/src/data/pipeline_facts.json`**:
   - `sampling_frequency_hz`: 360
   - `total_records`: 43
   - `excluded_records`: [102, 104, 107, 217, 202]
   - `exclusion_reasons`: "4 paced records (102, 104, 107, 217) and 1 subject-overlap record (202)"
   - `phase2_window`: `[R-90..R+109]`, 200 samples, 555.6 ms duration, 302.8 ms post-R delay
   - `phase4_window`: `[R-199..R]`, 200 samples, 555.6 ms duration, 0 ms post-R delay (purely causal)
   - `models`: RF and CNN frozen performance metrics.
3. Backend endpoints:
   - `/api/class-info`: returns `class_info.json`
   - `/api/pipeline-facts`: returns `pipeline_facts.json`

### C. DOM Text Sanitization & Typography (CR-04, CR-05, CR-19)
1. Clean all views:
   - Remove all raw LaTeX delimiters (`$`, `\`) from `CheckHeartbeatView.tsx` and `MethodLimitationsView.tsx`.
   - Format math using semantic HTML (`<sub>`, `<em>`, Unicode operators `×`, `·`, `±`, `≥`, `≤`).
   - Fix all glued words (`achieved0.00` -> `achieved 0.00`, `matchingpipeline.py` -> `matching pipeline.py`).
   - Audit and sanitize non-diagnostic language across all view components.
2. Comprehensive Vitest suite `dashboard_web/frontend/src/views/viewsTextSanity.test.tsx`:
   - Renders each view and asserts that text content contains no `$`, no raw `\`, no glued words, and no forbidden clinical terms.

### D. Per-View Error Boundaries & Accessibility (CR-20)
1. Create `dashboard_web/frontend/src/components/ErrorBoundary.tsx`:
   - Catches JavaScript errors anywhere in the child component tree.
   - Displays a clean error card matching the cream design tokens with an error message and a "Retry View" button.
2. In `App.tsx`:
   - Wrap each view route inside an `<ErrorBoundary viewName="...">`.
   - Add an accessible `aria-live="polite"` zone for live announcements.

### E. Print Stylesheet (CR-22)
In `dashboard_web/frontend/src/index.css`:
- Add `@media print` rules:
  - Hide `.sidebar`, `.topbar-nav`, `.action-buttons`, `.sample-chips`, `.btn-retry`.
  - Force background to white and text to black/neutral for printing.
  - Set `page-break-inside: avoid` on cards and chart containers.

---

## 3. Verification Criteria & Commands
1. `npm --prefix dashboard_web/frontend test -- --run`:
   - All tests pass, including new `formatters.test.ts` and `viewsTextSanity.test.tsx`.
2. `pytest dashboard_web/backend/tests/`:
   - All tests pass, including new test for `/api/class-info` and `/api/pipeline-facts`.
3. `npm --prefix dashboard_web/frontend run build`:
   - Compiles cleanly with zero errors.
