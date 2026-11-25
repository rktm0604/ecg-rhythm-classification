# Phase R3-0 Prompt: Revision 3 Audit, Findings Reproduction & Decisions D1–D4

## 1. Goal & Context
Phase R3-0 initiates **Revision 3** of the ECG Rhythm Classification web application.
Revision 3 focuses on an advanced UI/UX overhaul of the "Upload ECG (WAV)" pipeline, strict pipeline data correctness, and a completely rewritten, deterministic **Recommendation Engine v2** with non-diagnostic plain-language communication.

In Phase R3-0, we:
1. Re-run and audit all baseline regression gates (Phases 0–11 and R2-0 through R2-9).
2. Write test-first reproduction scripts / tests for findings **W-01 through W-15** cataloging observed vs required behavior.
3. Formulate Decisions D1 through D4 with clear options and recommendations for user approval.
4. Document the audit findings and reproduction suite in `docs/phases_r3/R3_0_REPORT.md`.

---

## 2. Technical Specifications

### A. Reproduction Suite for Findings W-01 through W-15
Test modules:
1. `dashboard_web/backend/tests/test_r3_reproductions.py`:
   - **W-01 (Edge Beats)**: Synthetic signal where R-peaks are placed near boundaries (e.g. sample 77 for Phase 2 $[-90, +109]$). Assert currently all 13 beats are retained and RR is copied, whereas required behavior is skipping edge beats and counting them (`Analysed N of M detected beats; K edge beats skipped`).
   - **W-04 (Recording Level via 90th Percentile)**: Nearest-rank 90th percentile formula $\lceil 0.9 \cdot n \rceil$ vs single highest beat.
   - **W-06 (Wilson 95% Confidence Interval)**: Wilson score interval test for ectopic proportion $k/n$. Specifically test $k=1, n=13 \implies [0.0137, 0.3331]$ within $0.0005$.
   - **W-13, W-14, W-15 (Recommendation Engine v1 Limitations)**: Demonstrate that legacy recommendation uses specialist types, deadlines ("1 to 2 weeks"), unsupported claims ("Frequent" from 1 beat), and ignores signal quality $Q < 0.5$.
2. `dashboard_web/frontend/src/views/r3_reproductions.test.tsx`:
   - **W-02 (Number Formatting Bypass & FWHM N/A)**: Detect unformatted float strings ($\ge 5$ decimals) and check FWHM presence in Phase 2.
   - **W-05 (Certainty C vs Probability)**: Detect `%` sign improperly attached to Certainty index $C = (1 - H) \cdot Q$.
   - **W-12 (Forbidden Medical Wording Lint)**: Crawl view text and flag occurrences of forbidden terms: `clinical`, `patient` (outside allowed split phrase), `triage`, `diagnos*` (outside negated disclaimers), `Holter`, `cardiologist`, `"within N days/weeks"`, `medication`, `dose`, `treatment`.

### B. Baseline Regression Gate Verification
Execute and verify 100% green:
1. `pytest tests/` (ML baseline, 29 tests)
2. `pytest dashboard_web/backend/tests/` (91 tests)
3. `npm --prefix dashboard_web/frontend test -- --run` (64 vitest tests)
4. `npm --prefix dashboard_web/frontend run build` (Vite build)
5. `python3 scripts/verify_r2_final.py` (Demo numbers: 45,673 / 45,693 beats, RF 0.3860 / 94.44%, CNN 0.2855 / 73.35%, Phase 4 0.3784 / 0.3460, missed 7 Q and 387 F, Q + record 100 = 0 rows, 43 records).

### C. Decisions D1 through D4 Formulation
- **D1**: Sign-off on recommendation wording in Section 2.6 (Plain language Grade 8, no doctor/specialist titles, no deadlines).
- **D2**: Confirm flag definition ($class \ne N \land level \ge MODERATE \land Q \ge 0.5$) and tier thresholds (T0, T1, T2, T3, T4).
- **D3**: Language support: English only with catalog structured for Hindi (recommended) vs English + Hindi immediate rollout.
- **D4**: Layout: 5-step wizard with dashboard-style Results step (recommended) vs single long scrolling page with sticky stepper.

---

## 3. Acceptance Criteria
1. Baseline test suites and demo numbers all PASS green.
2. Reproduction tests clearly reproduce findings W-01 through W-15.
3. Decisions D1 through D4 clearly presented to user with recommendations.
4. Detailed audit report compiled in `docs/phases_r3/R3_0_REPORT.md`.
