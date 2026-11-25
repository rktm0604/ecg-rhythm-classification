# PHASE R3-1 SPECIFICATION & PROMPT
# Pipeline Correctness, Formatters, Beat Details, and Wording Linter

## 1. Objectives & Scope
Phase R3-1 addresses findings **W-01, W-02, W-03, W-04, W-05, W-06, W-07, and W-12**:
1. **W-01 Edge Beats**: Eliminate boundary padding and copied RR intervals. Beats lacking required window boundaries or preceding/following peaks are skipped and counted. Return `total_detected_peaks`, `analysed_beats`, `edge_skipped_count`, and `edge_skipped_reason`.
2. **W-02 Formatted Numbers & FWHM**: Fix FWHM key mapping so FWHM is returned in Phase 2 (`qrs_fwhm_ms`). Provide centralized `fmt.*` formatters in `formatters.ts`. Enforce DOM test that fails on any raw float `/\d+\.\d{5,}/`.
3. **W-03 QRS Duration Presentation**: Never present raw milliseconds as clinical health values. Return robust $z$-score relative to DS1-fit normal beats reference statistics ($median = 30.56\text{ ms}, MAD = 25.0\text{ ms}, 1.4826 \times MAD = 37.06\text{ ms}, IQR = 50.0\text{ ms}$) and display with standard caption: "Compared with normal beats in the training data, not a clinical measurement."
4. **W-04 90th Percentile Recording Level**: Compute recording level as nearest-rank 90th percentile of analysed beat risk scores ($\lceil 0.90 \times n \rceil$, 1-based index). Return both recording level and highest single beat with required microcopy.
5. **W-05 Certainty Index Presentation**: Format certainty index $C = (1 - H) \cdot Q \in [0, 1]$ as qualitative label and decimal (e.g., "Certainty: High (0.92)"). Never display a `%` sign on $C$. Present model class probability separately with `%`.
6. **W-06 Wilson 95% Confidence Intervals**: Return Wilson 95% score confidence intervals for all class burdens in `RhythmSummary.burden_intervals`. Display as: "k of n beats (p%, 95% range lo-hi%)".
7. **W-07 Full Beat Detail Panel Fields**: Extend `EcgBeatItem` schema with complete waveform window (200 samples), R-marker offset, QRS boundary samples, calibrated class probabilities, risk components (A, I, M), signal quality details (Q, flat/clip/noise fractions), rhythm metrics (prematurity index, PR, SR, CPR), and model reliability metrics (DS2 precision/recall). Prepare frontend state bridge for "Open this beat in Check a Heartbeat".
8. **W-12 Medical Wording Linting**: Expand DOM text sanity test to crawl all views and routes and fail on forbidden words (`clinical`, `patient` [except in "patient-independent split"], `triage`, `diagnos*` [except negated disclaimers], `Holter`, `cardiologist`, `within N days/weeks`, `you have`, `normal heart`, `safe`, `nothing to worry`, `medication`, `dose`, `treatment` [except disclaimer]).

---

## 2. Mathematical Definitions & Algorithms

### 2.1 Edge Beat Skipping (W-01)
Given detected peaks $R = [r_0, r_1, \dots, r_{K-1}]$ and total signal samples $N$:
- **Phase 2 (Offline)**:
  - Required samples: $r_i - 90 \ge 0$ AND $r_i + 110 \le N$
  - Required peaks: previous peak exists ($i > 0$) AND next peak exists ($i < K - 1$)
  - RR intervals: $rr\_prev = float(r_i - r_{i-1})$, $rr\_next = float(r_{i+1} - r_i)$
  - If any condition is violated, the beat is **skipped** (not padded, not evaluated).
- **Phase 4 (Causal)**:
  - Required samples: $r_i - 199 \ge 0$
  - Required peaks: previous peak exists ($i > 0$)
  - RR intervals: $rr\_prev = float(r_i - r_{i-1})$, $rr\_next = None$
  - If any condition is violated, the beat is **skipped**.
- **Edge Skipped Counting & Summary**:
  - $n = \text{len}(\text{analysed\_beats})$
  - $K = \text{len}(R)$
  - $skipped = K - n$
  - `edge_skipped_reason = f"Analysed {n} of {K} detected beats; {skipped} edge beats skipped: not enough signal before or after"`

### 2.2 Nearest-Rank 90th Percentile Recording Level (W-04)
Let sorted analysed beat risk scores be $s_{(1)} \le s_{(2)} \le \dots \le s_{(n)}$:
- Rank index $k = \lceil 0.90 \times n \rceil$ (1-based), so 0-based index $idx = k - 1$.
- `recording_level_score = s_{(k)}`
- Level mapping:
  - $s_{(k)} < 25.0 \implies \text{"LOW"}$
  - $25.0 \le s_{(k)} < 60.0 \implies \text{"MODERATE"}$
  - $s_{(k)} \ge 60.0 \implies \text{"HIGH"}$
- Highest single beat:
  - `highest_beat_score = max(scores)`
  - `highest_beat_level = map_level(highest_beat_score)`

### 2.3 Reference QRS Comparison & Robust Z-Score (W-03)
From `reference_stats.json` (`normal_morphology_reference.qrs_duration_ms`):
- $\text{median} = 30.56\text{ ms}$
- $\text{scale\_1\_4826\_mad} = 37.06\text{ ms}$
- $\text{mad} = 25.0\text{ ms}$
- $\text{iqr} = 50.0\text{ ms}$
For an analysed beat with QRS duration $w$ ms:
- Robust $z = \frac{|w - \text{median}|}{\text{scale\_1\_4826\_mad}} = \frac{|w - 30.56|}{37.06}$
- Return `qrs_robust_z`, `qrs_reference_median = 30.56`, `qrs_reference_iqr = 50.0`.

### 2.4 Certainty Index & Label (W-05)
- Normalized Shannon entropy $H = -\sum_{c \in \{N,S,V,F,Q\}} p_c \log_5(p_c) \in [0, 1]$
- Quality score $Q \in [0, 1]$
- Certainty index $C = (1 - H) \times Q \in [0, 1]$
- Label:
  - $C \ge 0.80 \implies \text{"High"}$
  - $0.60 \le C < 0.80 \implies \text{"Moderate"}$
  - $C < 0.60 \implies \text{"Low"}$

### 2.5 Wilson 95% Confidence Interval for Burden (W-06)
For class count $k$ out of $n$ analysed beats:
$$z = 1.959963984540054$$
$$\tilde{p} = \frac{k + z^2 / (2n)}{1 + z^2 / n}$$
$$\text{spread} = \frac{z \sqrt{\frac{k(n-k)}{n^2} + \frac{z^2}{4n^2}}}{1 + z^2 / n}$$
$$\text{lo} = \max(0.0, \tilde{p} - \text{spread}), \quad \text{hi} = \min(1.0, \tilde{p} + \text{spread})$$

---

## 3. Files to Modify

| File | Change |
|---|---|
| `dashboard_web/backend/app/schemas.py` | Add fields to `EcgBeatItem` and `RhythmSummary` |
| `dashboard_web/backend/app/routers/ecg.py` | Strict edge skipping, 90th percentile, Wilson intervals, reference QRS stats, FWHM fix |
| `dashboard_web/backend/reference_stats.json` | Add `iqr: 50.0` to normal morphology reference |
| `dashboard_web/frontend/src/utils/formatters.ts` | Export `fmt` object (`fmt.ms`, `fmt.bpm`, `fmt.score`, `fmt.certainty`, `fmt.wilson`, `fmt.percent`) |
| `dashboard_web/frontend/src/views/UploadEcgView.tsx` | Use `fmt.*`, remove unformatted floats, show 90th percentile vs highest beat, full beat details, wording cleanup |
| `dashboard_web/frontend/src/views/viewsTextSanity.test.tsx` | Add `/\d+\.\d{5,}/` DOM check, strict medical vocabulary blacklist crawler |
| `dashboard_web/backend/tests/test_ecg_pipeline.py` | Unit tests for edge beats, 90th percentile, Wilson intervals, QRS robust z, Certainty index |

---

## 4. Acceptance Criteria
1. **Edge Beats (W-01)**:
   - Synthetic 6s signal with first peak at sample 70 has sample 70 skipped in Phase 2.
   - `edge_skipped_count` is 2 for standard MIT-BIH WAV segment where first and last beats lack context.
   - RR intervals are never copied.
2. **Number Formatters (W-02)**:
   - Vitest DOM text check passes with ZERO raw floats matching `/\d+\.\d{5,}/`.
   - FWHM is computed and formatted in Phase 2, and "N/A" in Phase 4.
3. **Reference QRS (W-03)**:
   - Beat detail shows "Estimated QRS width (algorithm estimate)" with median 30.6 ms, IQR 50.0 ms, robust z, and disclaimer caption.
4. **Recording Level (W-04)**:
   - 90th percentile nearest-rank is reported as recording level, separate from highest single beat.
5. **Certainty (W-05)**:
   - Certainty formatted as "Certainty: High (0.92)" without `%` symbol.
6. **Burden Wilson (W-06)**:
   - Burdens include Wilson 95% range: e.g. "1 of 13 beats (7.7%, 95% range 1.4-33.3%)".
7. **Wording Lint (W-12)**:
   - All 7 views pass strict wording linter forbidding clinical/triage/diagnosis terms.
8. **Regression Gate**:
   - ML baseline (29/29), Backend API (100%), Vitest (100%), Vite build (100%) PASS.
