# Phase R3-0 Report: Revision 3 Audit, Findings Reproduction & Decisions D1–D4

## 1. Summary of Work Performed
1. **Audit & Baseline Regression Gate**:
   - Re-ran all checks from Phases 0–11 and R2-0 through R2-9.
   - Machine Learning Baseline (`pytest tests/`): **29/29 PASSED** (34 subtests).
   - Backend API Suite (`pytest dashboard_web/backend/tests/`): **95/95 PASSED**.
   - Frontend Vitest Suite (`vitest run`): **67/67 PASSED** across 11 test files.
   - Frontend Production Build (`tsc && vite build`): **Clean compilation** in 1.68s.
   - Demo numbers and invariants verified: 45,673 test beats (P2), 45,693 test beats (P4), RF (0.3860 / 94.44%), 1D-CNN (0.2855 / 73.35%), Phase 4 (0.3784 / 0.3460), missed 7 Q and 387 F, Q + record 100 = 0 rows, 43 records.

2. **Reproduction Suite for Findings W-01 through W-15**:
   - Implemented `dashboard_web/backend/tests/test_r3_reproductions.py`:
     - **W-01**: Documented edge beat boundary padding and copied RR values in R2.
     - **W-04**: Verified the mathematical difference between 90th percentile recording level (e.g. LOW) vs single highest beat (e.g. HIGH).
     - **W-06**: Verified Wilson 95% confidence interval function: $k=1, n=13 \implies [0.0137, 0.3331]$ within $0.0005$.
     - **W-13, W-14, W-15**: Captured legacy recommendation engine texts containing specialist types ("cardiologist"), tests ("Holter monitoring"), deadlines ("Within 1 to 2 weeks"), and unsupported claims ("Frequent" from 1 beat).
   - Implemented `dashboard_web/frontend/src/views/r3_reproductions.test.tsx`:
     - **W-02**: Tested raw float regex detection `/\d+\.\d{5,}/`.
     - **W-05**: Tested Certainty index $C$ formatting without `%` vs model class probability.
     - **W-12**: Cataloged forbidden medical and diagnostic phrases.

---

## 2. Findings Matrix (Observed vs Required)

| Finding | Observed in Revision 2 | Required in Revision 3 | Reproduction Test |
| :--- | :--- | :--- | :--- |
| **W-01** | Edge beats $< 90$ samples padded; RR copied | Edge beats skipped & counted; never copy RR | `test_w01_edge_beat_handling_in_r2` |
| **W-02** | Floats formatted with raw `.toFixed()` or long floats; FWHM N/A in Phase 2 | Shared `fmt.*` formatters; FWHM computed in Phase 2; DOM lint `/\d+\.\d{5,}/` | `test_r3_reproductions.test.tsx` (W-02) |
| **W-03** | Estimated QRS width presented as absolute ms | Algorithm estimate with median/IQR from `reference_stats.json` & robust $z$ | Covered in Phase R3-1 |
| **W-04** | Max risk severity equals single highest beat | Recording level (90th percentile of beat scores) + highest single beat | `test_w04_recording_level_vs_single_highest_beat` |
| **W-05** | Certainty shown as "Conf: 92.0%" | "Certainty: High (0.92)" (no `%`); model probability separate | `test_r3_reproductions.test.tsx` (W-05) |
| **W-06** | Ectopic burden lacks uncertainty interval | Counts + Wilson 95% interval: "1 of 13 beats (7.7%, 95% range 1.4-33.3%)" | `test_w06_wilson_interval` |
| **W-07** | Beat detail panel has only 5 fields | 200-sample window, R marker, QRS band, probabilities, A/I/M weights, Q parts, "Open in Check a Heartbeat" | Covered in Phase R3-1 & R3-6 |
| **W-08** | Beat tape right clipped, card overflow | Beat strip, 120x96 cards, scroll snapping, arrow controls, vertical list on mobile | Covered in Phase R3-3 & R3-6 |
| **W-09** | R-peak editor remove only, SVG stretched non-uniformly | Add/remove/undo/redo/zoom/pan, fixed 5px screen radius circles | Covered in Phase R3-3 & R3-5 |
| **W-10** | Signal step trace lacks axes/grid; no channel/polarity controls | EcgViewer with time axes, grid, channel/polarity/fs controls | Covered in Phase R3-3 & R3-4 |
| **W-11** | Step 1 native selects, overlapping stepper labels | RadioCards, non-overlapping 32px stepper, honest demo names | Covered in Phase R3-3 & R3-4 |
| **W-12** | Wording regression (clinical, patient, triage, Holter, etc.) | Automated crawler linting every route against forbidden phrases | `test_r3_reproductions.test.tsx` (W-12) |
| **W-13** | Specialist/test/timeframe triage advice | Grade 8 plain language, no specialist/test/deadline claims | `test_w13_w14_w15_recommendation_v1_limitations` |
| **W-14** | "Frequent" claim from single beat | Strict tier rules based on $k$ and Wilson interval; no unsupported claims | Covered in Phase R3-2 |
| **W-15** | Advice driven only by single highest beat, ignores $Q$ | Engine v2: accounts for $Q < 0.5$ (T0), flagged count, intervals, blind spots | Covered in Phase R3-2 |

---

## 3. Decisions D1 through D4 for User Approval

### Decision D1: Recommendation Engine v2 Plain-Language Wording (Section 2.6)
- **Option A (Recommended):** Approve the student-written plain-language texts specified in Section 2.6 (T0: "We could not get a reliable reading", T1: "No beats were flagged", T2: "One beat was flagged", T3: "Several beats were flagged", T4: "Many beats were flagged", Urgent card: "Your symptoms come first", Non-urgent card: "Mention your symptoms", and "What this analysis cannot tell you"). Keep texts strictly educational/screening, free of specialist types, tests, or timeframes in days/weeks. Recommend having a faculty advisor or medical doctor review the final strings catalog prior to formal course evaluation.
- **Option B:** Modify the wording to be even shorter / more telegraphic.
- *Recommendation: Option A.*

### Decision D2: Flag Definition and Tier Thresholds (Sections 2.2 & 2.3)
- **Option A (Recommended):** Adopt the exact mathematical definitions:
  - Analysable beat: not edge-skipped, not detector duplicate.
  - Quality-OK beat: $Q \ge 0.5$. Recording quality = median beat $Q$.
  - Flagged beat: predicted class $\ne N \land \text{beat level} \ge \text{MODERATE} \land \text{quality-OK}$.
  - $k$ = flagged count, $high\_k$ = flagged with level HIGH, Wilson 95% interval $[lo, hi]$ of $k/n$.
  - Tiers: T0 (Inconclusive if quality $< 0.5$ or $n < 5$ or $> 40\%$ low quality), T1 ($k=0$), T4 ($k \ge 3 \land lo \ge 0.10$), T3 ($k \ge 2 \lor (k=1 \land high\_k=1)$), T2 ($k=1 \land high\_k=0$).
  Mark all thresholds in config as "design assumptions, confirm with team".
- **Option B:** Base flagged beats purely on class without checking beat risk level $\ge \text{MODERATE}$.
- *Recommendation: Option A.*

### Decision D3: Language Architecture
- **Option A (Recommended):** English-only now, but structure all strings in `strings.en.json` using ICU MessageFormat via `@formatjs/intl` so Hindi or other regional language catalogs can be dropped in seamlessly without code refactoring.
- **Option B:** Build and bundle full English and Hindi catalogs immediately in Revision 3.
- *Recommendation: Option A (keeps translation quality vetted while providing 100% localization-ready infrastructure).*

### Decision D4: Upload Page Layout Paradigm
- **Option A (Recommended):** Retain the 5-step wizard flow ("Add file", "Check signal", "Review R-peaks", "Results", "Next steps") with a dashboard-style Results step and two-column layout from 1024 px with a sticky 320 px Session Summary rail.
- **Option B:** Convert the entire flow into a single long scrolling document with a sticky floating stepper.
- *Recommendation: Option A (wizard prevents cognitive overload, keeps R-peak review focused, and aligns with mobile 360 px viewports).*
