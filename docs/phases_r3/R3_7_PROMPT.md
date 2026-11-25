# PHASE R3-7 SPECIFICATION & PROMPT
# Full Quality Assurance, Edge-Case Verification, Usability Plan & Final Regression Gate

## 1. Objectives & Scope
Phase R3-7 completes the Revision 3 overhaul by executing comprehensive verification across all quality bars and deliverables in Sections 3.7 and 4:
1. **Multi-Session & Determinism Verification (`scripts/verify_r3_qa.py`)**:
   - Run all 3 demo recordings (`normal_100`, `arrhythmia_200`, `tricky_213`) 3 times consecutively through `/api/ecg/analyze` and `/api/recommend`.
   - Assert identical deterministic JSON output and identical recommendation hashes across repetitions, with zero state leakage between sessions.
2. **Comprehensive Edge-Case Suite (`dashboard_web/backend/tests/test_r3_edge_cases.py`)**:
   - W-01 boundary edge-beat skipping for both `phase2_offline` and `phase4_causal`.
   - Stereo channel selection (`channel=0` vs `channel=1`).
   - `fs_override` and `invert_polarity` controls.
   - 60-second recording handling.
   - Zero/one/three peaks rejection (< 2 peaks -> HTTP 422; 3 peaks -> T0 inconclusive).
   - All beats low quality (`Q < 0.50` -> T0 inconclusive).
   - Urgent symptom combined with T0 (`tier_id == "T0"`, `next_step.index == 4`, `urgent == True`, urgent card first).
   - Every urgent and non-urgent symptom combination.
   - Number parity cross-check on every response.
3. **Frontend Quality & DOM Checks**:
   - Verify bundle size (`<= 250 KB` gzipped).
   - Verify WCAG contrast script (`node scripts/check_contrast.mjs` -> 20/20 pass).
   - Verify zero raw float leaks (`/\d+\.\d{5,}/`) and zero W-12 forbidden vocabulary across all routes (`viewsTextSanity.test.tsx`).
   - Live browser verification on `http://127.0.0.1:5173` via the `browser` subagent (checking Steps 1–5, 360/768/1280/1920 viewports, and capturing visual evidence if supported, or documenting exact live DOM checks).
4. **Documentation Deliverables**:
   - `docs/USABILITY_TEST_PLAN.md`: 6 structured tasks (add a demo, find heart rate, remove false peak, find flagged beat, read advice, export report), success criteria, and a note-taking sheet for 5 participants (without fabricating any results).
   - `docs/SRS_DELTA.md`: Revision 3 delta covering WAV intake, R-peak editing, Recommendation Engine v2, and new test cases.
   - Update `docs/TRACEABILITY.md` with Revision 3 requirements and verification IDs.
5. **Final Regression Gate**:
   - Re-run every check from Phases 0–11, R2, and R3-0..R3-7 (`pytest tests/`, `pytest dashboard_web/backend/tests/`, `npm test`, `npm run build`, `verify_r2_final.py`, `verify_r3_qa.py`, `check_contrast.mjs`) and produce a complete PASS/FAIL table in `docs/phases_r3/R3_7_REPORT.md`.

---

## 2. Verification Commands
- `python3 -m pytest dashboard_web/backend/tests/test_r3_edge_cases.py -v`
- `python3 scripts/verify_r3_qa.py`
- `node scripts/check_contrast.mjs`
- `npm --prefix dashboard_web/frontend test`
- `npm --prefix dashboard_web/frontend run build`
- `pytest tests/`
- `python3 -m pytest dashboard_web/backend/tests/`
- `python3 scripts/verify_r2_final.py`
