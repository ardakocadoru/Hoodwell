# Phase 1 — GitHub Actions CI Verification

| Field | Value |
|---|---|
| Tester | Gizem Sel (`selgizem`) |
| Date (UTC) | 2026-12-10 |
| Pull Request | https://github.com/ardakocadoru/Hoodwell/pull/6 (Draft, `feature/qa-integration` → `main`) |
| Commit under test | `d006cb348104c4bf2fa46d38fce0ee670ee0eb65` |
| Base (`main`) | `06bbefcc61be7da0199076a1061b015d1d5fe87f` |
| Workflow run | https://github.com/ardakocadoru/Hoodwell/actions/runs/48577077015 |
| Trigger | `pull_request` |
| Run created / completed | 2026-12-10T15:11:14Z / 2026-12-10T15:12:37Z |
| Runner image | `ubuntu-26.04` (image version 20261129.15.1) |
| Tool versions (printed by every job) | Node.js v24.12.0, npm 11.6.2, Expo CLI 58.1.16 |
| `GITHUB_TOKEN` permissions (from job log) | `Contents: read`, `Metadata: read` |

## 1. Check results (actual)

| Check | Status | Duration | Job URL |
|---|---|---|---|
| `typecheck` | PASS | 1m10s | https://github.com/ardakocadoru/Hoodwell/actions/runs/48577077015/job/149260371730 |
| `lint` | PASS | 1m13s | https://github.com/ardakocadoru/Hoodwell/actions/runs/48577077015/job/149260371146 |
| `unit-tests` | PASS — 33 tests, 10 suites, 33 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo | 1m9s | https://github.com/ardakocadoru/Hoodwell/actions/runs/48577077015/job/149260371801 |
| `expo-doctor` | **FAIL** — `19/20 checks passed`, `22 packages out of date`, `Process completed with exit code 1` | 1m21s | https://github.com/ardakocadoru/Hoodwell/actions/runs/48577077015/job/149260371912 |

Overall run conclusion: `failure`, caused solely by the `expo-doctor` job.

## 2. Independence of the checks (verified)

- All four jobs started at the same time (15:11:16Z) and each ran to completion. The `expo-doctor` failure did not cancel or skip the other jobs, which confirms `fail-fast: false`.
- In every job, the shared steps succeeded: checkout, Node.js setup, `npm ci`, the manifest verification (`git diff --exit-code -- package.json package-lock.json`) and version printing.
- In every job, exactly one check step ran and the other three were `skipped` by their `if: matrix.check == …` condition.

## 3. Expo Doctor result

The `expo-doctor` failure is an **existing dependency compatibility finding** in the dependency set already on `main`. It is not introduced by this pull request, which changes no dependencies, `package.json` or `package-lock.json` (confirmed by the passing manifest-verification step in all jobs).

The package table reported in CI is identical to the local baseline: 3 minor and 19 patch mismatches, 22 in total. See [QA-001](issues/QA-001-expo-sdk-dependency-drift.md). The full job log is stored at [`evidence/phase-1/ci-expo-doctor-job.log`](evidence/phase-1/ci-expo-doctor-job.log).

## 4. Independent verification

The tester independently verified the results above with GitHub CLI (`gh run view 48577077015`, `gh pr checks 6`):

- typecheck PASS, lint PASS, unit-tests PASS, expo-doctor FAIL.
- All four jobs completed their execution.
- Expo Doctor passed 19/20 checks and reported 22 dependency version mismatches.
- The same failure was reproduced locally and in GitHub Actions.

## 5. Warnings emitted by the run

| Source | Warning | Impact | Follow-up |
|---|---|---|---|
| GitHub Actions annotation (all 4 jobs) | "Node.js 20 is deprecated. The following actions target Node.js 20 but are being forced to run on Node.js 24: actions/checkout@v4, actions/setup-node@v4." | None on results: the actions ran on Node 24 and every step except Expo Doctor succeeded. Workflow maintenance debt. | Upgrade proposal in [ci-action-versions.md](ci-action-versions.md); awaiting approval |
| Node.js runtime in tooling (Expo CLI / ESLint dependencies) | `[DEP0040] The punycode module is deprecated`, `[DEP0169] url.parse() …` | Informational. Emitted by third-party tooling, not by project code. | None; recorded only |
| `npm ci` | `eslint@9.39.5` is no longer supported | Informational | See [npm-audit-findings.md](npm-audit-findings.md) |

## 6. Observations

- **Package count:** CI's `npm ci` added 825 packages, compared with 821 locally on macOS. The difference comes from platform-specific optional dependencies (Linux vs macOS). The lockfile was not modified on either platform.
- **`npm ci` warnings in CI:** the same `eslint@9.39.5` deprecation warning and the same audit summary (18 vulnerabilities: 1 critical, 3 high, 14 moderate) as locally.
- **No push run:** only the `pull_request` event produced a run. The `push` trigger is limited to `main` by design.

## 7. Requirement status

| Requirement | Status | Evidence |
|---|---|---|
| **Task 2** — GitHub Actions automatically runs typecheck, lint and Expo Doctor on every pull request | **VERIFIED.** The workflow ran on a real pull request; all three mandatory checks (plus unit tests) ran as independent jobs and reported their own results; failures are not suppressed. | PR #6, run 48577077015, commit `d006cb3` |
| Project passes Expo Doctor | **FAIL — open finding [QA-001](issues/QA-001-expo-sdk-dependency-drift.md).** Existing dependency compatibility issue (22 packages); unresolved and preserved. Not introduced by PR #6. | Job 149260371912 |

The Task 2 verdict concerns the CI capability. The Expo Doctor FAIL is a correct detection of a real project issue: the check works as intended.

## 8. Re-verification after the action upgrade (run 2)

| Field | Value |
|---|---|
| Commit under test | `49a8bb2b5bc479fdf4cb273557451e0bcc10349c` (`ci: modernize GitHub Actions and document CI verification`) |
| Workflow run | https://github.com/ardakocadoru/Hoodwell/actions/runs/48583437465 (`pull_request`, PR #6) |
| Run started / completed | 2026-12-10T15:41:13Z / 2026-12-10T15:42:02Z |
| Actions resolved | `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1` (v7.0.1), `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` (v7.2.0) |
| Runner / tools | Runner 2.338.2; Node.js v24.12.0, npm 11.6.2, Expo CLI 58.1.16 |

| Check | Status | Duration | Job ID |
|---|---|---|---|
| `typecheck` | PASS | 48s | 149283177246 |
| `lint` | PASS | 46s | 149283177145 |
| `unit-tests` | PASS — 33 tests, 10 suites, 33 pass, 0 fail | 45s | 149283176109 |
| `expo-doctor` | **FAIL** — 19/20 checks, 22 packages out of date, exit code 1 | 49s | 149283177144 |

- **Node.js 20 deprecation warning: resolved.**
  - The run has no Node.js 20 annotation; the only annotation is the Expo Doctor `Process completed with exit code 1`.
  - "Node.js 20" / "node20" appears 0 times in the full run log.
- **Independence preserved.**
  - The four jobs ran in parallel and all completed.
  - The shared steps (checkout, setup-node, `npm ci`, manifest verification, version print) succeeded in every job.
  - Exactly one check step ran per job.
- **QA-001 unchanged and unresolved.** The 22-package Expo Doctor table is identical to run 1. No Expo or React Native dependency was modified.
