# [QA-003] Different issues are merged as duplicates when they share generic words ("Sokak lambası …", "… bozuk")

> **Published:** [https://github.com/ardakocadoru/Hoodwell/issues/9](https://github.com/ardakocadoru/Hoodwell/issues/9) on 2026-12-11. This file is the source text of the issue.

| Field | Value |
|---|---|
| Classification | Confirmed defect (false positives in duplicate detection) |
| Related requirement | Task 6: duplicates are evaluated using location, **text similarity** and category |
| Severity | **Medium**: a merged report becomes a group member, and approving the head's resolution also resolves the members (`review_resolution`). A distinct, unfixed issue can therefore be closed as "Çözüldü". |
| Reproducibility | Always: 7/7 false-positive cases (partition F) on the server and the client, plus 1/1 focused reproduction |
| Component | `private.text_overlap` / `private.duplicate_score` (`0007_outage_area_and_duplicates.sql`); `src/lib/duplicates.ts` |
| Labels (proposed) | `bug`, `backend`, `qa` |

## Requirement basis

The requirement groups **similar reports of the same issue**. `docs/contracts.md:295` states the intended behaviour: the rule is conservative and does not merge when the texts are not similar. The scores follow the documented formula, but the outcome contradicts both the requirement and the contract's stated intent. Two different problems ("the street lamp is off" and "the lamp post is bent") are merged because they share the generic words "Sokak lambası". This was measured as 7 of 7 false positives in partition F. Classified as a **confirmed defect** (accuracy failure against the requirement).

## Description

Text similarity is the share of shared word prefixes. For short descriptions, two generic shared words, such as the object name ("Sokak lambası", "Çöp konteyneri", "Traffic"), already give an overlap of 0.5–0.75. Combined with a short distance and the same category, the score exceeds 0.78, although the words that describe the actual problem differ.

## Environment

Same as QA-002: commit `49a8bb2`, isolated local Supabase, synthetic data.

## Steps to reproduce

1. `supabase db reset` (local)
2. `psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -X -f tests/duplicates/repro-defects.sql`, section "QA-003": "Sokak lambası yanmıyor" (lamp is off), then 4 m away "Sokak lambası direği eğilmiş" (lamp pole is bent), both `lighting`.

## Expected result

Not grouped: different problems on the same object.

## Actual result

`text_overlap = 0.667`, **grouped as duplicate = true**.

All 7 cases of partition F were grouped (server):

| Case | Earlier | Later | Overlap | Score |
|---|---|---|---|---|
| F01 | Kaldırım kırık | Kaldırıma araçlar park ediyor | 0.500 | 0.841 |
| F02 | Sokak lambası yanmıyor | Sokak lambası direği eğilmiş | 0.667 | 0.894 |
| F03 | Çöp konteyneri kırık | Çöp konteyneri yanlış yere konmuş | 0.667 | 0.887 |
| F04 | Su sayacı bozuk | Su borusu bozuk | 0.500 | 0.847 |
| F05 | Parktaki çeşme bozuk | Parktaki kamera bozuk | 0.667 | 0.877 |
| F06 | Traffic light not working | Traffic camera not working | 0.750 | 0.916 |
| F07 | Yolda çukur var | Yolda çalışma var, yol kapalı | 0.500 | 0.813 |

Overall server precision on the dataset: 0.821 (32 TP / 7 FP), and all 7 FPs come from this pattern.

## Evidence

- `docs/qa/evidence/defects/QA-003-query-result.log` (re-captured 2026-12-11, identical result)
- `docs/qa/evidence/phase-3/duplicates-defect-repro.log`
- `docs/qa/evidence/phase-3/duplicates-server-run.log` and `duplicates-server-results.json` (partition F)
- Screenshot: `docs/qa/evidence/defects/QA-003-terminal-screenshot.png`. A genuine terminal screenshot taken by the tester on 2026-12-11 (00:39:47). It shows the output of `bash scripts/qa/show-defect-evidence.sh QA-003`, which displays the verified psql result from `QA-003-query-result.log` (transaction-control lines hidden) without re-running any test. Cropped to the terminal output only; nothing else was changed.

## Suggested direction (for the team to decide)

Weight the words that differ (e.g. ignore stop/generic words per category, or require overlap on the "problem" words), or require a higher overlap for short texts. Re-measure with `tests/duplicates/evaluate-server.ts` so that recall does not drop.
