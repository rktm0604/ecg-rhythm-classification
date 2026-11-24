# PHASE 1 PROMPT: Project Scaffold, Design Tokens, App Shell, Navigation, Disclaimer, CI/Test Harness

## 1. Goal
Establish a robust, modern, decoupled full-stack application structure in `dashboard_web/`. Create the FastAPI backend service with initial health and status endpoints, and construct the React + TypeScript frontend application configured with Vite. Enforce the project design system through centralized CSS variables in `tokens.css` (Cream palette, typography, radii, spacing, class and level tokens). Implement the responsive App Shell with top bar, persistent medical disclaimer, and 6-view left sidebar navigation (with mobile drawer down to 360px viewport). Set up the automated test harness (pytest for backend, Vitest + testing-library for frontend) with zero regressions.

## 2. Directory Structure and Exact Files
```
dashboard_web/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── config.py
│   │   └── main.py
│   ├── tests/
│   │   ├── __init__.py
│   │   └── test_health.py
│   └── requirements.txt
└── frontend/
    ├── package.json
    ├── tsconfig.json
    ├── tsconfig.node.json
    ├── vite.config.ts
    ├── index.html
    └── src/
        ├── tokens.css
        ├── index.css
        ├── main.tsx
        ├── App.tsx
        ├── App.test.tsx
        ├── setupTests.ts
        └── components/
            ├── TopBar.tsx
            ├── Sidebar.tsx
            ├── DisclaimerBanner.tsx
            └── ViewPlaceholder.tsx
```

## 3. Design Tokens and Exact Values (tokens.css)
All styling must reference these exact tokens without hard-coded color overrides:
- **Core Surfaces & Text:**
  - `--color-bg: #FAF3E0` (Cream background)
  - `--color-surface: #FFFBF0` (Card/container surface)
  - `--color-surface-alt: #F3E9D2` (Subtle alternate surface / hover)
  - `--color-border: #E3D5B8` (Border lines)
  - `--color-text: #2B2118` (Primary text)
  - `--color-text-muted: #6B5B48` (Muted secondary text, contrast $\ge 4.5:1$ on `#FAF3E0`)
  - `--color-primary: #1F5F5B` (Teal primary accent)
  - `--color-secondary: #B5532F` (Rust secondary accent)
- **3-Level Risk Categories (with text + icon):**
  - LOW: text `--color-level-low: #3F7D4E`, background `--color-level-low-bg: #E4F0E6`
  - MODERATE: text `--color-level-moderate: #C98A1B`, background `--color-level-moderate-bg: #FDF1D6`
  - HIGH: text `--color-level-high: #A63D40`, background `--color-level-high-bg: #F8E3E1`
  - Error: text `--color-error: #A63D40`, background `--color-error-bg: #F8E3E1`
- **AAMI 5-Class Categorization:**
  - `N`: `--color-class-n: #1F5F5B`
  - `S`: `--color-class-s: #C98A1B`
  - `V`: `--color-class-v: #B5532F`
  - `F`: `--color-class-f: #6D4C8C`
  - `Q`: `--color-class-q: #5A6B7A`
- **Model Palette:**
  - Random Forest: `--color-model-rf: #1F5F5B`
  - 1D-CNN: `--color-model-cnn: #B5532F`
  - Majority Baseline: `--color-model-majority: #8A7B66`
  - RR-only Logistic Regression: `--color-model-rr: #6B5B48`
- **ECG Waveform Elements:**
  - Waveform stroke: `--ecg-stroke: #2B2118`
  - Grid line: `--ecg-grid: #E3D5B8`
  - R-Peak marker: `--ecg-r-peak: #B5532F`
  - QRS span band: `--ecg-qrs-band: rgba(31, 95, 91, 0.15)`
- **Typography & Elevation:**
  - `--font-heading: 'Source Serif 4', Georgia, serif`
  - `--font-body: 'Inter', system-ui, -apple-system, sans-serif`
  - Base size: `16px`, line-height: `1.55`, tabular numbers enabled for metrics/tables
  - Border radius: `--radius-default: 10px`
  - Box shadow: `--shadow-card: 0 1px 2px rgba(43, 33, 24, 0.08)`
  - Spacing scale: `--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 24px`, `--space-6: 32px`, `--space-7: 48px`

## 4. UI Layout and App Shell Specifications
- **Navigation:** Left sidebar fixed on desktop (width 260px) containing navigation links for exactly 6 views:
  1. `Overview`: Phase 2 summary, class counts, minority-class warnings
  2. `Model comparison`: DS1 validation vs DS2 test, per-class metrics, confusion matrix
  3. `Offline vs causal`: Phase 4 causal comparison & deltas
  4. `Test predictions`: Saved prediction explorer
  5. `Check a Heartbeat`: Live beat analyzer & 3-level risk categorization
  6. `Method & limitations`: Methodology, split protocol, risk mathematics
- **Top Bar:** Fixed header displaying app title "ECG Rhythm Classification", academic subtitle, and status pill indicating API/artifact status.
- **Persistent Disclaimer Banner:** Directly below top bar on every view:
  `Academic prototype only. Not a medical device. Not for diagnosis or treatment.`
- **Responsive Viewport:** Mobile hamburger menu toggles a slide-out drawer on viewports $\le 768\text{px}$. No horizontal scrolling allowed down to $360\text{px}$ screen width.
- **Accessibility:** Semantic HTML tags (`<header>`, `<nav>`, `<main>`, `<aside>`), visible keyboard focus rings (`:focus-visible`), ARIA landmarks and roles (`role="alert"` on disclaimer).

## 5. Backend Service Specifications
- **Framework:** FastAPI with Uvicorn.
- **CORS:** Configured for development frontend origins (`http://localhost:5173`, `http://127.0.0.1:5173`, etc.).
- **Endpoint:** `GET /api/health` returning JSON:
  ```json
  {
    "status": "healthy",
    "version": "1.0.0",
    "service": "ecg-rhythm-dashboard-backend",
    "phase2_artifacts_present": true,
    "phase4_artifacts_present": true
  }
  ```
- **Error Model:** Typed JSON errors using `HTTPException` with structured `detail` payload.

## 6. Acceptance Criteria
1. `dashboard_web/backend/` and `dashboard_web/frontend/` cleanly organized.
2. `tokens.css` contains all design system variables without hard-coded color leakages.
3. App Shell renders TopBar, persistent Disclaimer, responsive Sidebar with 6 view links, and active View container.
4. Mobile layout functions smoothly at $360\text{px}$ with drawer navigation and zero horizontal overflow.
5. Backend `GET /api/health` returns status `healthy` with artifact checks.
6. Backend tests pass via pytest.
7. Frontend unit tests pass via Vitest testing shell, navigation, tokens, and disclaimer banner.
8. Regression gate across Phase 0 and Phase 1 passes cleanly.

## 7. Verification Steps
1. Run backend tests: `pytest dashboard_web/backend/tests/ -v`.
2. Run frontend tests: `npm test` inside `dashboard_web/frontend/`.
3. Build frontend: `npm run build` inside `dashboard_web/frontend/`.
4. Run full regression gate: existing 29 ML unit tests + backend health tests + frontend tests.
