# [QA-005] README setup instructions are outdated: lists 4 of 12 migrations and says Node.js "20 veya üstü"

> **Published:** [https://github.com/ardakocadoru/Hoodwell/issues/11](https://github.com/ardakocadoru/Hoodwell/issues/11) on 2026-12-11. This file is the source text of the issue.

| Field | Value |
|---|---|
| Classification | Confirmed defect (documentation) |
| Related requirement | Task 1 / general: reproducible project setup |
| Severity | **Low**: a new developer following the README gets a database without migrations 0005–0012 (resolution review, duplicates, outage areas, rate limits, roles, push, Muhtar, sign-up) and may use an unsupported Node.js version |
| Reproducibility | Always (static content) |
| Component | `README.md` |
| Labels (proposed) | `documentation`, `qa` |

## Steps to reproduce

1. Open `README.md`, line 55 (requirements table) and lines 215–223 (migration list).
2. Compare with `supabase/migrations/` and with Expo SDK 58's Node.js requirement.

## Expected result

- The migration list (or the instruction) covers all 12 files `0001`–`0012`, or tells the reader to run `supabase db reset` / apply every file in order.
- The Node.js requirement matches Expo SDK 58: **≥ 22.13** (the repository pins 24.12.0 in `.nvmrc`; `npm test` additionally needs ≥ 22.18 for type stripping).

## Actual result

- `README.md:55`: `| Node.js | 20 veya üstü | node -v ile kontrol edin |`
- `README.md:219-222`: only `0001_init.sql`, `0002_neighbourhoods.sql`, `0003_private_helpers.sql`, `0004_security_hardening.sql` are listed.
- `supabase/migrations/` contains 12 migrations. All 12 are required: the local stack used for QA applies 0001–0012, and the authorization and E2E tests depend on 0005–0012.

## Evidence

- `docs/qa/evidence/defects/QA-005-source-lines.log`: captured `grep`/`sed`/`ls` output with line numbers (README lines 55 and 219–222, the 12 migration files, Expo and React Native `engines` ranges)
- `README.md` at commit `49a8bb2`, lines 55 and 215–223
- `ls supabase/migrations` → 12 files
- `docs/qa/evidence/phase-2/db-reset.log` (all 12 migrations applied)
- Screenshot: `docs/qa/evidence/defects/QA-005-terminal-screenshot.png`. A genuine terminal screenshot taken by the tester on 2026-12-11 (00:40:29). It shows the output of `bash scripts/qa/show-defect-evidence.sh QA-005`, which displays README lines 55 and 217–223, the 12 migration files and Expo's Node.js `engines` range without re-running any test. Cropped to the terminal output only; nothing else was changed.
- Phase 1 baseline (`docs/qa/phase-1-baseline.md`): Node.js requirement verified against the Expo SDK 58 docs
