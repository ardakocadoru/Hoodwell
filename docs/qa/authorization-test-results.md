# Task 3 — Role-Based Authorization and Security Test Results

| Field | Value |
|---|---|
| Tester | Gizem Sel (`selgizem`) |
| Date (UTC) | 2026-12-10 |
| Commit under test | `49a8bb2` (`feature/qa-integration` = `main` application code + QA files) |
| Environment | Isolated local Supabase stack: Supabase CLI 3.6.0, OrbStack (Docker 29.8.2), Postgres 17.12.0.006, PostgREST v16.7; API `127.0.0.1:54321`, DB `127.0.0.1:54322` |
| Data | `supabase db reset`: migrations 0001–0012 plus `supabase/seed.sql`. The database contains only the 5 synthetic `@hoodwell.test` accounts (verified before each run). |
| Safety | No `supabase login` or `link`. The `hoodwell-push` cron job was unscheduled after every reset, and 0 push tokens exist, so no outbound push requests were sent. pgTAP runs in one transaction and rolls back. |
| Test code | `supabase/tests/rls/authorization.test.sql` (pgTAP, 47 assertions); `tests/integration/authorization-http.test.ts` (17 tests, real Auth/REST/Storage APIs via `@supabase/supabase-js`); guard in `tests/integration/env.ts` |

## 1. Results summary

| Suite | Command | Result | Evidence |
|---|---|---|---|
| Database / RLS (pgTAP) | `supabase test db supabase/tests/rls` | **47/47 PASS**; rerun in final regression: 47/47 | `evidence/phase-2/pgtap-run2.log`, `evidence/final-regression/pgtap.log`, per-test TAP `evidence/phase-2/pgtap-verbose.tap` |
| HTTP: authentication, storage, signed URLs | `npm run test:integration` | **17/17 PASS** (0 fail, 0 cancelled); rerun in final regression: 17/17 | `evidence/phase-2/http-integration-run2.log`, `evidence/final-regression/http-integration.log` |
| Regression: existing unit tests | `npm test` | 33/33 PASS | — |

The two failed first attempts were caused by test-code mistakes, not by the application. Both logs are kept as evidence:
- `pgtap-run1.log`: 46/47. The test used the outage type `electricity`; the enum is `{water, power}`.
- `http-integration-run1.log`: 6 passed, 11 cancelled. The test location lay outside the İstinye service area, and the application correctly rejected it with `22023 Seçilen konum hizmet bölgesinin dışında`.

## 2. Mandatory scenarios

| # | Requirement | Verdict | Key evidence (test IDs) |
|---|---|---|---|
| S1 | A resident cannot change the status of a reported issue | **PASS** | S1-N1/N1b direct `UPDATE status` → `42501`; S1-N2 `update_problem_status` → `42501`; S1-N3 `submit_resolution` → `42501`; S1-N4 insert with `status` → `42501`; S1-N5 `DELETE` → `42501`; status unchanged (test 10). Positive controls: resident may cancel own report (S1-P1); problem manager may change status (S1-P2); even the manager cannot set `resolved` directly (S1-N6, `22023`). |
| S2 | An outage officer can only create outages in assigned neighbourhoods | **PASS** | Officer (İstinye and Emirgan) can insert in both (S2-P1/P2). Insert into Pınar or Reşitpaşa → `42501` (S2-N1/N2); on behalf of another user → `42501` (S2-N3); moving an outage to Pınar → `42501` (S2-N4); resident and problem manager → `42501` (S2-N5/N6). |
| S3 | An Emirgan resident cannot view İstinye outages | **PASS** | Emirgan resident: 0 rows by id and by neighbourhood (S3-N1/N2); `close_outage`/`delete_outage` → `42501` (S3-N3/N4). Positive controls: İstinye resident sees it (S3-P1), Emirgan resident sees Emirgan outages (S3-P2). |
| S4 | A user cannot access another user's photos without authorization | **PASS**, with one documented design observation | DB level: unattached upload hidden (S4-N1); upload into another's folder → `42501` (S4-N2); attaching another's upload → `42501` (S4-N3); photos of a cancelled report hidden (S4-N4/N5); pending resolution photo hidden from residents (S4-N6); anonymous → 0 (S4-N7). HTTP level: SU-N1…N7 (below). |

### 2.1 Legitimate vs. unauthorized photo access (observed)

| Access | Actor | Observed | Test |
|---|---|---|---|
| Own uploads (attached or unattached, also after cancellation) | Owner | Allowed | S4-P2, S4-P3, SU-P1 |
| Photo attached to an **active** report | Any signed-in member, any neighbourhood | **Allowed (by design)** | S4-I1, SU-I1 |
| Unattached upload | Another user | Denied | S4-N1, SU-N1, SU-N2 |
| Photo of a cancelled report | Another user | Denied | S4-N4, S4-N5 |
| Upload into another user's report folder | Another user | Denied | S4-N2, SU-N3 |
| Pending resolution photo | Resident / reviewer of the neighbourhood | Denied / Allowed | S4-N6 / S4-P4 |
| Anything | Anonymous | Denied | S4-N7, SU-N4 |

### 2.2 Signed URLs (tested separately, HTTP)

| ID | Check | Result |
|---|---|---|
| SU-N1 | Signed URL requested by an unauthorized user | Refused |
| SU-P2 | Signed URL opened without any session | HTTP 200 with the exact bytes (bearer link) |
| SU-N5 | Signed URL after expiry (1 s TTL, fetched after 3 s) | Rejected |
| SU-N6 | Tampered token | Rejected |
| SU-N7 | Valid token reused for another object path | Rejected |
| SU-O1 (observation) | URL issued **before** the report was cancelled, fetched after cancellation | **HTTP 200**: still valid until expiry. A new URL is correctly refused after cancellation. |

## 3. Authentication and unauthenticated access

| ID | Check | Result |
|---|---|---|
| AUTH-P1 | Valid seed credentials | Session issued |
| AUTH-N1 | Wrong password | Rejected; no session |
| AUTH-N2 | Unknown account | Rejected; no session |
| AUTH-N3/N4 | Anonymous read of problems / outages | No rows |
| AUTH-N5 | Anonymous call to `update_problem_status` | Rejected |

## 4. Findings

| ID | Type | Description | Severity |
|---|---|---|---|
| OBS-S4-1 | Design observation, needs product decision | Photos attached to an active report are readable by **every** signed-in member in **all** neighbourhoods (`private.problem_photo_visible` checks membership only). It is consistent with the code comment in `0010_muhtar_assistant.sql`. Whether the requirement intends neighbourhood scoping must be decided by the team. | n/a until decided |
| RISK-SU-1 | Risk (confirmed behaviour) | A signed URL created before a report is cancelled keeps working until it expires. The app uses a 3600 s TTL (`PHOTO_RULES.signedUrlSeconds`, `src/lib/photos.ts:12`, used in `src/lib/backend/supabase.ts:251`), so a cancelled report's photo can remain reachable for up to 1 hour by anyone holding the link. This is inherent to Supabase signed URLs; mitigation would be a shorter TTL. | Low |
| ENV-1 | Environment note | OrbStack publishes the local stack ports on `0.0.0.0`, making the disposable test database reachable from the local network while it runs. The stack is stopped after testing. | n/a |

No confirmed authorization defect was found in the four mandatory scenarios.
