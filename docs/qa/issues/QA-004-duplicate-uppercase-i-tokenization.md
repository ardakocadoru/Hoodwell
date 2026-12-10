# [QA-004] Upper-case Latin "I" is lowered to Turkish "ı": "LIGHTS FLICKERING" and "lights flickering" have 0 text overlap

> **Published:** [https://github.com/ardakocadoru/Hoodwell/issues/10](https://github.com/ardakocadoru/Hoodwell/issues/10) on 2026-12-11. This file is the source text of the issue.

| Field | Value |
|---|---|
| Classification | Confirmed defect (text normalisation) |
| Related requirement | Task 6: text similarity in duplicate detection |
| Severity | **Low**: affects text that is written in capitals and contains the letter I (English words, or Turkish words written with a Latin keyboard). Such duplicates are missed. |
| Reproducibility | Always: server and client, plus 1/1 focused reproduction |
| Component | Server: `0007_outage_area_and_duplicates.sql:69` `lower(translate(p, 'Iİ', 'ıi'))`. Client: `src/lib/duplicates.ts:45` `toLocaleLowerCase('tr-TR')` |
| Labels (proposed) | `bug`, `backend`, `i18n`, `qa` |

## Requirement basis

The requirement detects similar reports regardless of how they are typed. `docs/contracts.md:291` specifies Turkish lower-casing ("Türkçe küçük harf"). That rule is correct for Turkish, but the app also ships an English UI (`locales/en.json`, language picker), so reports can be written in English. Turkish lower-casing turns the Latin "I" into "ı", so English text in capitals no longer matches the same text in lower case. Classified as a **confirmed defect (Low)**: the documented rule has an unintended side effect for a supported language.

## Description

Both implementations map every upper-case `I` to dotless `ı`. "LIGHTS" therefore becomes "lıghts" and no longer matches "lights", and "FLICKERING" becomes "flıckerıng". Only the English case (G03) was executed; other mixed-keyboard Turkish spellings were not tested.

## Environment

Same as QA-002: commit `49a8bb2`, isolated local Supabase, synthetic data.

## Steps to reproduce

1. `supabase db reset` (local)
2. `psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -X -f tests/duplicates/repro-defects.sql`, section "QA-004": "LIGHTS FLICKERING", then 3 m away "lights flickering", both `lighting`.

## Expected result

Text overlap 1 and grouped as duplicate (identical text apart from letter case).

## Actual result

`text_overlap = 0`, **grouped as duplicate = false**. Dataset case G03 is a false negative on both the server (overlap 0.000, score 0.697) and the client.

## Evidence

- `docs/qa/evidence/defects/QA-004-query-result.log` (re-captured 2026-12-11, identical result)
- `docs/qa/evidence/phase-3/duplicates-defect-repro.log`
- `docs/qa/evidence/phase-3/duplicates-server-run.log` (case G03), `duplicates-client-run.log`
- Screenshot: `docs/qa/evidence/defects/QA-004-terminal-screenshot.png`. A genuine terminal screenshot taken by the tester on 2026-12-11 (00:40:08). It shows the output of `bash scripts/qa/show-defect-evidence.sh QA-004`, which displays the verified psql result from `QA-004-query-result.log` (transaction-control lines hidden) without re-running any test. Cropped to the terminal output only; nothing else was changed.

## Suggested direction (for the team to decide)

Compare both a Turkish-lowered and a plain-lowered form, or fold `ı/i` to one letter before comparing.
