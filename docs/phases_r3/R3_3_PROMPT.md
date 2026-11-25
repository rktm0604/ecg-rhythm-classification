# PHASE R3-3 SPECIFICATION & PROMPT
# Design System Extension, Contrast Script, and Shared Component Library

## 1. Objectives & Scope
Phase R3-3 implements the design tokens extension, WCAG AA contrast verification script, and shared component library specified in Sections 3.2 and 3.3 of the Revision 3 Master Prompt:
1. Extend `dashboard_web/frontend/src/tokens.css` with exact design tokens:
   - `--accent-weak: rgba(31, 95, 91, 0.08);`
   - `--focus: #1F5F5B;` (3px outline, 2px offset)
   - `--radius-lg: 14px;`
   - `--tap: 44px;` minimum target size
   - Motion tokens: `--dur-fast: 150ms;`, `--dur: 200ms;`, `ease-out`, all disabled under `@media (prefers-reduced-motion: reduce)`
   - Type scale: `h1` (32/40 Source Serif 4 600), `h2` (22/30), `body` (16/24), `small` (14/20), `label` (12/16 uppercase letter-spacing 0.06em in muted text)
   - Page container: max-width 1200px
   - Spacing: 4, 8, 12, 16, 24, 32, 48 px
   - High-contrast text tokens:
     - Warning: `--color-warning-text: #7A5200;` on `--color-warning-bg: #FDF1D6;` (ratio ~6.5:1 >= 4.5:1)
     - Success: `--color-success-text: #1C5428;` on `--color-success-bg: #E4F0E6;` (ratio ~4.6:1 >= 4.5:1)
     - Error: `--color-error-text: #991B1B;` on `--color-error-bg: #F8E3E1;` (ratio ~5.9:1 >= 4.5:1)
     - Muted text: `--color-text-muted: #5C5346;` on `#FAF3E0` and `#FFFBF0` (ratio >= 4.5:1)
   - Tier and step colors: T0 (muted `#6B5B48`), T1 (success), T2 and T3 (warning), T4 and urgent (error).
2. Create `scripts/check_contrast.mjs`:
   - Computes relative luminance and WCAG contrast ratio for all text/background token pairs.
   - Enforces minimum 4.5:1 for normal text and 3.0:1 for large text/borders.
   - Returns exit code 0 if all pass, 1 if any fail.
3. Build the shared component library in `dashboard_web/frontend/src/components/shared/`:
   - `Stepper`: 5-step responsive ordered list with 32px circles, aria-current="step", mobile collapsing.
   - `DropZone`: 5 states (idle, hover/drag-over, invalid, reading, selected).
   - `FileChip`: Displays file metadata with Replace and Remove actions.
   - `RadioCard` and `RadioCardGroup`: Card-based radio selection for models and experiments.
   - `MetricTile`: Value, title, unit/subtext, optional icon or status pill.
   - `Gauge`: Value against thresholds with "why this matters" tooltip.
   - `LevelBadge`: Risk level / tier badge with icon + text.
   - `ClassChip`: AAMI class chip (N, S, V, F, Q) with color, symbol, and glossary tooltip.
   - `EcgViewer`: Canvas trace with SVG overlay, min-max decimation, 10s default viewport, minimap, wheel/pinch zoom & drag pan, Fit button, time axis (0.04s minor / 0.2s major grid), crosshair readout, fixed 5px screen radius markers with 2px #FFFBF0 stroke (W-09 fix), HTML overlay labels, RR interval hover labels, keyboard operable, accessible table alternative.
   - `BeatCard`: 120 x 96 px with 60-point sparkline, class chip, level icon, and time.
   - `Drawer`: Slide-over drawer on desktop, bottom sheet on mobile, Esc to close, focus trapped.
   - `Accordion`: Accessible expand/collapse details component.
   - `Tooltip`: Hover and focus accessible glossary tooltip.
   - `StepFooter`: Sticky footer with Back/Next and disabled reasons.
   - `InlineAlert`: Alert banners with severity, title, and body.
   - `EmptyState`: Empty state illustration/icon, title, body, action button.
   - `i18n.ts`: Helper `t(key, params)` accessing `strings.en.json`.
4. Create dev showcase view `dashboard_web/frontend/src/views/DevComponentsView.tsx` (`#dev/components`) and unit tests for keyboard navigation and accessibility.

---

## 2. Verification Commands
- `node scripts/check_contrast.mjs`
- `npm --prefix dashboard_web/frontend test`
- `npm --prefix dashboard_web/frontend run build`
- `pytest tests/`
- `python3 -m pytest dashboard_web/backend/tests/ -v`
- `python3 scripts/verify_r2_final.py`
