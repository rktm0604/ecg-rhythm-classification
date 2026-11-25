# Usability Test Plan — Upload ECG (WAV) Pipeline

> **Status:** Protocol prepared for team execution with 5 classmate participants. No usability test sessions have been conducted yet; do not record or claim results until sessions are run.

## 1. Study Objectives
Evaluate whether first-time users can complete the 5-step single-lead ECG audio screening workflow without confusion, misinterpreting screening estimates as clinical diagnoses, or overlooking model blind spots.

## 2. Participant Profile & Setup
- **Participants:** 5 classmates (non-clinical engineering/science students).
- **Environment:** Desktop browser (`1280×800`) and mobile viewport (`360×740`) running the local dashboard (`http://127.0.0.1:5173`).
- **Moderator Rule:** Think-aloud protocol; no hints unless the participant is stuck for > 90 seconds.

---

## 3. Tasks & Success Criteria

| Task ID | Task Prompt Given to Participant | Target Step | Success Criteria |
|---|---|---|---|
| **UT-01** | *"Load the MIT-BIH Record 100 demo recording and check whether it passes the signal quality gate."* | Step 1 → Step 2 | Participant selects `Demo: MIT-BIH Record 100 (10s excerpt)`, clicks `Check signal`, and correctly identifies `"This looks like an ECG"`. |
| **UT-02** | *"Find the mean heart rate and recording duration for this recording."* | Step 2 / Step 4 | Participant reads the exact mean heart rate (BPM) and duration (10.0 s) without confusing RR milliseconds with BPM. |
| **UT-03** | *"Remove one R-peak marker in the editor, observe what happens, then undo your edit."* | Step 3 | Participant selects a peak marker, removes it (`Delete` or Remove button), observes `Edits Made: 1` and stale/re-run prompt, and restores it via `Undo`. |
| **UT-04** | *"Find which beat was flagged, open its detailed breakdown, and check its certainty."* | Step 4 | Participant identifies the flagged beat (`S`), opens the Beat Detail Drawer, and reads Certainty (0.00–1.00, no `%`) separately from model probability. |
| **UT-05** | *"Read the screening advice, tick 'Chest pain, pressure or tightness', and explain how the advice changed."* | Step 5 | Participant identifies the baseline step (`Step 1: Keep your report`), ticks the urgent symptom, and observes escalation to `Step 4: Get urgent medical care` without changes to beat risk scores. |
| **UT-06** | *"Export the analysis summary without raw signal data."* | Step 5 | Participant uses `Download JSON` (leaving `Include signal` unchecked) or `Print / Save PDF` / `Copy summary text`. |

---

## 4. Note-Taking Sheet (Template — 1 Copy Per Participant)

| Field | Entry |
|---|---|
| **Participant ID** | `P1 / P2 / P3 / P4 / P5` |
| **Viewport** | `Desktop (1280px) / Mobile (360px)` |
| **Date** | `YYYY-MM-DD` |

| Task | Completed? (Yes / With Hint / No) | Time (sec) | Confusion / Errors Observed | Verbatim Quote |
|---|---|---|---|---|
| **UT-01** Add demo & check signal | | | | |
| **UT-02** Find heart rate & duration | | | | |
| **UT-03** Remove & undo R-peak | | | | |
| **UT-04** Find flagged beat & certainty | | | | |
| **UT-05** Read advice & test symptom escalation | | | | |
| **UT-06** Export report | | | | |

**Post-Test Debrief Questions:**
1. *What did the "Recording level" vs "Highest single beat" mean to you?*
2. *Did anything on the page sound like a medical diagnosis? If yes, what?*
3. *What was the most confusing screen or label?*
