# [QA-002] Duplicate detection never groups reports 24.5–35 m apart (effective radius ≈ 24.5 m, requirement 35 m)

> **Published:** [https://github.com/ardakocadoru/Hoodwell/issues/8](https://github.com/ardakocadoru/Hoodwell/issues/8) on 2026-12-11. This file is the source text of the issue.

| Field | Value |
|---|---|
| Classification | **Requirement conflict: confirmed, reproducible behaviour that needs a product decision.** The code matches the team's own design contract, but that design cannot meet the 35 m requirement as written. |
| Related requirement | Task 6: similar reports within **35 m** and 72 h are detected as duplicates |
| Severity | **Medium**: about 30% of the required radius (24.5–35 m) can never produce a duplicate, so the same issue is reported several times and handled separately |
| Reproducibility | Always: deterministic formula. 2/2 harness runs (client and server), 1/1 focused reproduction |
| Component | `supabase/migrations/0007_outage_area_and_duplicates.sql` (`private.duplicate_score`, `private.problems_detect_duplicate`); client copy `src/lib/duplicates.ts` |
| Labels (proposed) | `bug`, `backend`, `qa` |

## Requirement basis (read first)

- **Requirement (assignment, Task 6, and `docs/contracts.md:286`, HW-RES-001 TR-02):** a new report is compared with open group heads within **35 m** and **72 h**, and similar reports in that window are duplicates.
- **Documented design (`docs/contracts.md:288-292`):** `similarity = 0.45·location + 0.30·text + 0.25·category`, threshold 0.78, `location = 1 − (distance/35 m)²`. The implementation follows this exactly, on the server and on the client.
- **Conflict:** with this formula, even an *identical* report in the same category cannot reach 0.78 beyond ≈ 24.5 m. So the 35 m window is never used beyond 24.5 m.
- **Why this is not filed as a coding error:** the code does what the contract says. Whether "within 35 m" means "duplicates are detected up to 35 m" (then the formula or threshold must change) or "35 m is only the search window" (then the requirement text should say so) is a **product decision**. QA's position: as written, the requirement is not met for identical reports 24.5–35 m apart.

## Description

The 35 m distance filter is applied correctly, but the score also has to reach 0.78. With `score = 0.45·(1 − (d/35)²) + 0.30·overlap + 0.25·sameCategory`, even identical text (overlap 1) in the same category needs `0.45·(1 − (d/35)²) ≥ 0.23`, so `d ≤ 24.47 m`. Between 24.5 m and 35 m no pair can ever be grouped.

## Environment

| Item | Value |
|---|---|
| Commit | `49a8bb2` (application code identical to `main` `06bbefc`) |
| Backend | Isolated local Supabase (CLI 3.6.0, Postgres 17, PostGIS), migrations 0001–0012 plus seed |
| Data | Synthetic only (seed accounts `@hoodwell.test`) |

## Preconditions

Local stack running and reset (`supabase start`, `supabase db reset`).

## Steps to reproduce

1. `psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -X -f tests/duplicates/repro-defects.sql`
2. Read section "QA-002". It creates two identical `road` reports ("Yolda büyük bir çukur var") 1 hour apart, first 30 m apart, then 20 m apart as a control.

## Expected result

According to the requirement as written: both pairs (≤ 35 m, ≤ 72 h, same text and category) are grouped as duplicates. According to the documented formula, only the 20 m pair is grouped, so the observed result matches the design but not the requirement.

## Actual result

| Distance (PostGIS) | Grouped |
|---|---|
| 29.93 m | **false** |
| 19.95 m (control) | true |

Boundary analysis (identical text and category; server): the last distance that groups is 24.44 m (score 0.7805); from 24.54 m on (score 0.7787) nothing groups, including 29.93 m, 34.42 m and 34.92 m.

## Evidence

- `docs/qa/evidence/defects/QA-002-query-result.log`: focused reproduction re-captured on 2026-12-11 (genuine psql output, identical result)
- `docs/qa/evidence/phase-3/duplicates-defect-repro.log`: focused reproduction (genuine psql output)
- `docs/qa/evidence/phase-3/duplicates-server-run.log`: boundary table BVA-D-* and cases A13 (27.93 m) and A14 (31.92 m), both false negatives
- `docs/qa/evidence/phase-3/duplicates-server-results.json`, `duplicates-client-run.log`
- Screenshot: `docs/qa/evidence/defects/QA-002-terminal-screenshot.png`. A genuine terminal screenshot taken by the tester on 2026-12-11 (00:39:15). It shows the output of `bash scripts/qa/show-defect-evidence.sh QA-002`, which displays the verified psql result from `QA-002-query-result.log` (transaction-control lines hidden) without re-running any test. Cropped to the terminal output only; nothing else was changed.

## Suggested direction (for the team to decide)

Make the distance term reach the threshold at 35 m (e.g. a linear `1 − d/35`, or a lower threshold for close text matches), then rerun `tests/duplicates/evaluate-server.ts`. Keep the client copy in `src/lib/duplicates.ts` consistent.
