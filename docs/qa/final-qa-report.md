# Hoodwell: Phase 2 QA & Integration Final Test Report

| Field | Value |
|---|---|
| Tester | Gizem Sel (`selgizem`), QA & Integration |
| Report date | 2026-12-10 (final runs); updated 2026-12-11 (supplementary emulator checks, defect screenshots, issues published) |
| Repository | `ardakocadoru/Hoodwell`, branch `feature/qa-integration` ([Draft PR #6](https://github.com/ardakocadoru/Hoodwell/pull/6) → `main`). QA deliverables committed in `8b6b236`. |
| Commit under test | `49a8bb2b5bc479fdf4cb273557451e0bcc10349c`. Application code is identical to `origin/main` `06bbefcc61be7da0199076a1061b015d1d5fe87f`; the branch adds only CI and QA files. |
| Not tested | The unmerged feature stack (`eas-build` ⊂ `offline-sync` ⊂ `push-notifications` ⊂ `muhtar-chat` ⊂ `staff-role-admin`). All results below apply to `main`'s application code only (see §0). |
| Toolchain | Node 24.12.0, npm 11.6.2, Expo SDK 58 (`expo` 58.0.20, CLI 58.1.16), Supabase CLI 3.6.0, OrbStack (Docker 29.8.2), Maestro 2.13.0, JDK 17.0.21.1, Android emulator 37.3.10.0 (API 35) |
| Data and safety | All database testing ran on an **isolated local Supabase stack** with synthetic `@hoodwell.test` accounts. There was no `supabase login` or `link` and no remote database access. The push cron job was disabled. No secrets appear in any evidence (scanned for JWT, `sb_*`, `pk.*`, tokens and passwords). |

Status definitions: **PASS** / **FAIL** (executed); **BLOCKED** (cannot run with the available resources); **NOT EXECUTED** (not run). BLOCKED and NOT EXECUTED are never counted as PASS. A task is *Verified* only when all of its mandatory checks were executed.

## 0. Tested version and teammates' deliverables

Verified with `git merge-base --is-ancestor <commit> 49a8bb2` after `git fetch --all --prune` on 2026-12-11.

| Teammate | Deliverable (commit) | In the tested version? |
|---|---|---|
| Zuhal Çolak | On-device photo masking and outage/duplicate map layers (`f974ccf`, merged into `main`) | **Yes.** Tested: map layers in E2E, masking and EXIF on the emulator (AND-12a, AND-14a/b) |
| Kaan Erk Toraman | EAS development/test builds (`8a123c4`, `feature/eas-build`) | **No** (not merged into `main`) |
| Kaan Erk Toraman | Offline queue for submissions and status edits (`18cddfd`, `feature/offline-sync`) | **No** |
| Kaan Erk Toraman | Push registration and notification taps (`c8770eb`, `feature/push-notifications`) | **No** |
| Kaan Erk Toraman | Muhtar chat interface (`a7d0604`, `feature/muhtar-chat`) | **No** |
| Kaan Erk Toraman | Staff-role management UI and locale resources (`6b04824`, `527612d`, `b7ce778`, `feature/staff-role-admin`) | **No** |

Tested commit: `49a8bb2` on `feature/qa-integration` (application code = `origin/main` `06bbefc`). Kaan's seven commits sit on five stacked, unmerged branches and were not tested; testing them would need the team to merge them first (outside this assignment's scope).

## 1. Mandatory tasks: final status

| # | Task | Status | Summary | Details |
|---|---|---|---|---|
| 1 | Repository access | **COMPLETED** | Write access; working branch `feature/qa-integration`; Draft PR #6 | — |
| 2 | CI with typecheck, lint, Expo Doctor | **VERIFIED** | GitHub Actions matrix (4 independent checks, `fail-fast: false`, SHA-pinned actions v7, `contents: read`). Runs 48577077015, 48583437465 and 48655067322 (on the delivery commit `8b6b236`): typecheck, lint and unit tests PASS; Expo Doctor **FAIL** (`22 packages out of date`), a genuine finding (QA-001, #7), not suppressed | `phase-1-ci-verification.md` |
| 3 | Role-based authorization (4 scenarios) | **VERIFIED** (main) | pgTAP 47/47 PASS, HTTP 17/17 PASS, rerun in final regression with the same result. All 4 scenarios are enforced at database/API level. One design question (OBS-S4-1) and one low risk (RISK-SU-1) recorded | `authorization-test-results.md` |
| 4 | Maestro E2E for the demo flow | **VERIFIED** (Android emulator) | All **8** README steps automated and PASS in **2/2** final runs. iOS NOT EXECUTED (no Xcode). The 7-vs-8 discrepancy is documented | `e2e-android-results.md`, `demo-flow-discrepancy.md` |
| 5 | Android compatibility and functional testing | **INCOMPLETE** (partially verified) | Emulator: 14 checks PASS (build, install, launch, all functional flows, plus camera path, EXIF removal and plate masking labelled *emulator only*). BLOCKED 3 (real camera hardware, real GPS, push: not in tested version); NOT EXECUTED 2 (face detection / real-photo accuracy, release build). No physical-device result exists | `e2e-android-results.md` §2 |
| 6 | Duplicate detection accuracy | **VERIFIED** | 84 labelled cases (80 evaluable on the server), runtime on the real trigger. Boundary analysis at 35 m and 72 h. Requirement and implementation measured separately. QA-003 and QA-004 are confirmed defects; QA-002 is a confirmed requirement conflict (the code matches `docs/contracts.md`, which cannot meet 35 m) | `duplicate-detection-evaluation.md` |
| 7 | GitHub Issues for confirmed defects | **COMPLETED** (published 2026-12-11) | 5 issues #7–#11 (QA-001…QA-005), each with steps, expected/actual, severity, reproducibility and a genuine screenshot linked to committed evidence. QA-002 is labelled `question` (requirement conflict) | `issues/`, §5 |

## 2. Execution totals

| Suite | Executed with | Total | PASS | FAIL | BLOCKED | NOT EXECUTED |
|---|---|---|---|---|---|---|
| CI checks (per PR) | GitHub Actions | 4 | 3 | 1 (Expo Doctor → QA-001) | 0 | 0 |
| Unit tests (regression) | `npm test` | 33 | 33 | 0 | 0 | 0 |
| Authorization, database (pgTAP) | `supabase test db` | 47 | 47 | 0 | 0 | 0 |
| Authorization, HTTP (auth, storage, signed URLs) | `npm run test:integration` | 17 | 17 | 0 | 0 | 0 |
| Duplicate dataset regression tests | `node --test tests/duplicates/dataset.test.ts` | 8 | 8 | 0 | 0 | 0 |
| Duplicate boundary checks vs requirement (distance 35 m, time 72 h, score threshold) | server harness | 3 | 2 (time, threshold) | 1 (distance → QA-002) | 0 | 0 |
| E2E demo steps (Android emulator, 2 runs) | Maestro | 8 | 8 | 0 | 0 | 0 |
| E2E demo steps on iOS | — | 8 | 0 | 0 | 0 | 8 (no Xcode) |
| Android checks AND-1…AND-16 (19 incl. sub-checks 12a/b, 14a/b/c) | emulator | 19 | 14 | 0 | 3 | 2 |
| **Total** | | **147** | **132** | **2** | **3** | **10** |

Final regression on 2026-12-10, after all changes: typecheck exit 0, lint exit 0, unit 33/33, duplicate tests 8/8, pgTAP 47/47, HTTP 17/17 (`evidence/final-regression/`).

## 3. Additional tests (performed where feasible)

| Area | Status | Result / reason |
|---|---|---|
| Authentication: invalid credentials, unknown account, unauthenticated access | **PASS** | AUTH-P1, AUTH-N1…N5 (part of the 17 HTTP tests) |
| Negative report submissions | **PASS** (limited) | Out-of-area location: disabled in the Android picker (`android-neg-out-of-service-area.png`) and rejected by the server, `22023 Seçilen konum hizmet bölgesinin dışında` (`phase-2/http-integration-run1.log`). Too-short description: rejected by `problems_description_check` (`phase-3/duplicates-server-run.log`, cases D07/G05/G08). |
| Photo privacy (face/plate masking, EXIF removal) | **PASS (partial, emulator only)** / NOT EXECUTED | EXIF segment removed from the camera original before upload (AND-14a); one synthetic plate auto-masked (AND-14b, see OBS-AND-3). Face detection and real-photo accuracy NOT EXECUTED (AND-14c) |
| Duplicate boundary values | **PASS / FAIL** | See Task 6 (time conforms; distance → QA-002) |
| Offline sync | **NOT EXECUTED** | Exists only on the unmerged `feature/offline-sync` branch, so it is not part of `main` |
| TR/EN localization switch | **PASS** (limited) | Language switch on the sign-in screen works (EN launch screen, TR in every E2E run); no full string audit |
| Regression (33 existing + new tests) | **PASS** | See §2 |

## 4. Duplicate detection metrics (server, authoritative)

Requirement labels vs observed trigger results on 80 evaluable cases. Four cases were rejected by input validation (outside the service area, or description too short).

| Set | n | TP | TN | FP | FN | Accuracy | Precision | Recall | F1 |
|---|---|---|---|---|---|---|---|---|---|
| **All** | 80 | 32 | 19 | 7 | 22 | **0.637** | **0.821** | **0.593** | **0.688** |
| A, true duplicates | 14 | 12 | 0 | 0 | 2 | 0.857 | 1.000 | 0.857 | 0.923 |
| F, shared generic words | 7 | 0 | 0 | 7 | 0 | 0.000 | 0.000 | n/a | n/a |
| BVA distance | 11 | 5 | 2 | 0 | 4 | 0.636 | 1.000 | 0.556 | 0.714 |
| BVA time | 5 | 3 | 2 | 0 | 0 | 1.000 | 1.000 | 1.000 | 1.000 |

Client on all 84 cases: accuracy 0.631, precision 0.821, recall 0.571, F1 0.674. Client vs server: 1 disagreement out of 80 (BVA-D-24.5: sphere vs ellipsoid distance). Boundaries: time 72 h 00 m groups and 72 h 01 m does not (conforms); distance stops grouping at ≈ 24.5 m instead of 35 m (QA-002).

## 5. Confirmed defects and requirement conflicts (GitHub issues)

| ID | Title | Severity | Reproducibility | Evidence |
|---|---|---|---|---|
| [QA-001](https://github.com/ardakocadoru/Hoodwell/issues/7) (#7) | Expo Doctor fails: 22 dependencies do not match Expo SDK 58 | Medium | 4/4 (3 local, 1 CI; re-run 2026-12-11 shows the identical 22-package list) | CI job log, local logs, `defects/QA-001-expo-doctor-rerun.log`. Screenshot: `defects/QA-001-expo-doctor-terminal-screenshot.png` (genuine, taken by the tester, cropped to the terminal panel) |
| [QA-002](https://github.com/ardakocadoru/Hoodwell/issues/8) (#8) | Duplicate detection never groups reports 24.5–35 m apart. **Requirement conflict**: the code follows the documented formula (`docs/contracts.md:286-292`), which cannot reach the 35 m requirement; needs a product decision | Medium | Always (re-run 2026-12-11: identical) | `defects/QA-002-query-result.log`, `phase-3/duplicates-defect-repro.log`, server boundary table. Screenshot: `defects/QA-002-terminal-screenshot.png` |
| [QA-003](https://github.com/ardakocadoru/Hoodwell/issues/9) (#9) | Different issues merged as duplicates when they share generic words | Medium | Always (7/7; re-run identical) | `defects/QA-003-query-result.log`, partition F. Screenshot: `defects/QA-003-terminal-screenshot.png` |
| [QA-004](https://github.com/ardakocadoru/Hoodwell/issues/10) (#10) | Upper-case "I" lowered to "ı": case-only differences get 0 text overlap | Low | Always (re-run identical) | `defects/QA-004-query-result.log`, case G03. Screenshot: `defects/QA-004-terminal-screenshot.png` |
| [QA-005](https://github.com/ardakocadoru/Hoodwell/issues/11) (#11) | README lists 4 of 12 migrations and says Node.js "20 veya üstü" | Low | Always (static) | `defects/QA-005-source-lines.log` (`README.md:55`, `:219-222`, migration folder listing, Expo/RN `engines`); `phase-2/db-reset.log`. Screenshot: `defects/QA-005-terminal-screenshot.png` |

Screenshots: QA-002…004 are backend rules with no visible UI difference, so their evidence is unmodified query output re-captured on 2026-12-11 (`evidence/defects/`). All five confirmed defects have a genuine terminal screenshot taken by the tester on 2026-12-11 (`evidence/defects/QA-00N-*screenshot.png`), cropped to the terminal output only. QA-001 shows a live `expo-doctor` run; QA-002…004 show the verified query results via `scripts/qa/show-defect-evidence.sh` (no test re-run); QA-005 shows the README lines and the migration folder. No screenshot was generated or simulated by the agent. The Android and E2E evidence includes 24 genuine emulator screenshots (`phase-5/e2e-run1|2/screenshots/`), plus the screenshots for the observations below.

## 6. Observations, suspected issues and open questions (not filed)

| ID | Type | Description | Evidence |
|---|---|---|---|
| OBS-S4-1 | Design question | Photos attached to an active report are readable by every signed-in member in **all** neighbourhoods. Should this be scoped to the neighbourhood? | `authorization-test-results.md` S4-I1, SU-I1 |
| RISK-SU-1 | Risk (Low) | A signed URL issued before a report was cancelled works until it expires (TTL 3600 s) | SU-O1 |
| DUP-3 | Requirement question | A different category is never grouped (the score is at most 0.75 < 0.78). Is the category meant to be a hard gate? | C01…C08 |
| DUP-5 | Limitation | Paraphrases are not detected (word-prefix overlap, no synonyms) | E02…E09 |
| OBS-REPORT-50M | Question | The report form's "nearby open reports" hint uses 50 m (`src/app/report.tsx:60`) while duplicates use 35 m | Source |
| OBS-AND-1 | Usability (Low) | With the keyboard open, "Bildirimi gönder" cannot be scrolled into view on Android | `phase-5/android-obs-keyboard-hides-submit.png` |
| OBS-AND-2 | Suspected (1/10) | The FAB and header sometimes did not appear after sign-in with system animations disabled (reduced motion). Not proven | `phase-5/android-susp-fab-missing*.{png,txt}` |
| OBS-AND-3 | Suspected (1 synthetic case) | Plate auto-mask leaves the first digit's blurred outline faintly visible at its left edge; door-number text was not auto-masked (the editor warns about this) | `phase-5/android-emu-mlkit-0{1,2}-*.png` |
| DEMO-7v8 | Question | The assignment says 7 demo steps; the README has 8 | `demo-flow-discrepancy.md` |

## 7. Traceability

| Requirement | Tests | Result |
|---|---|---|
| R2 CI | CI matrix (4 checks) | Verified; Expo Doctor FAIL → QA-001 |
| R3.1 Resident cannot change status | S1-N1…N6, S1-P1/P2, AUTH-N5 | PASS |
| R3.2 Outage officer limited to assigned neighbourhoods | S2-P1/P2, S2-N1…N6 | PASS |
| R3.3 Emirgan resident cannot see İstinye outages | S3-P1/P2, S3-N0…N4, E2E-8 | PASS |
| R3.4 Photo access and signed URLs | S4-P1…P4, S4-N1…N7, S4-I1, SU-P1/P2, SU-N1…N7, SU-I1, SU-O1 | PASS (+ OBS-S4-1, RISK-SU-1) |
| R4 Demo flow E2E | E2E-1…E2E-8 × 2 runs (Android) | PASS; iOS NOT EXECUTED |
| R5 Android | AND-1…AND-16 (19 checks) | 14 PASS (3 of them emulator-only supplements), 3 BLOCKED, 2 NOT EXECUTED → Incomplete |
| R6 Duplicate accuracy | 84 cases, BVA-D/T/X, metrics | Measured; QA-003/004 defects, QA-002 requirement conflict |
| R7 GitHub issues | QA-001…QA-005 → #7–#11 | Published |

## 8. Deliverables in this branch

- **CI:** `.github/workflows/ci.yml`, `.nvmrc`.
- **Authorization tests:** `supabase/tests/rls/authorization.test.sql`; `tests/integration/{env.ts,authorization-http.test.ts}`; `npm run test:integration`.
- **Duplicate evaluation:** `tests/duplicates/{dataset.ts,evaluate.ts,evaluate-server.ts,dataset.test.ts,repro-defects.sql}`.
- **E2E:** `.maestro/demo-flow.yaml`, `.maestro/subflows/*.yaml`, `scripts/qa/run-e2e-android.sh`, `scripts/qa/make-synthetic-plate.swift` (synthetic ML Kit test image), `scripts/qa/show-defect-evidence.sh` (displays verified defect evidence for screenshots).
- **Local stack config:** `supabase/config.jsonc`, `supabase/.gitignore`, `supabase/README.md` (from `supabase init`; local-only ports).
- **Reports:** this file, `phase-1-baseline.md`, `phase-1-ci-verification.md`, `phase-2-environment-setup.md`, `authorization-test-results.md`, `duplicate-detection-evaluation.md`, `e2e-android-results.md`, `demo-flow-discrepancy.md`, `npm-audit-findings.md`, `ci-action-versions.md`, `issues/QA-001…005`.
- **Evidence:** `docs/qa/evidence/phase-1|2|3|5|final-regression/`, `docs/qa/evidence/defects/` (per-defect captures). Raw Maestro output of all attempts (≈209 MB) is kept outside the repository.
