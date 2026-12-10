# Phase 1 — Dependency Baseline, Quality Checks and CI

| Field | Value |
|---|---|
| Date (UTC) | 2026-12-10 |
| Tester | Gizem Sel (`selgizem`) |
| Branch | `feature/qa-integration` |
| Commit under test (Target A) | `06bbefcc61be7da0199076a1061b015d1d5fe87f` (identical to `origin/main`) |
| `origin/main` | `06bbefcc61be7da0199076a1061b015d1d5fe87f` |
| `origin/feature/staff-role-admin` (Target B, top of the feature stack) | `b7ce778438bcee3c287dfbb7c769ca2b844b489a` — **not tested in Phase 1** |
| OS | macOS (Darwin 24.6.0) |
| Node.js | v24.12.0 |
| npm | 11.6.2 |
| Expo SDK (`expo` in lockfile) | 58.0.20 |
| Expo CLI (`npx expo --version`) | 58.1.16 |
| expo-doctor | 1.21.9 |

Status vocabulary: `PASS`, `FAIL`, `BLOCKED`, `NOT EXECUTED`. Only executed results are reported as PASS or FAIL.

## 1. Version requirements

| Requirement | Source | Satisfied by v24.12.0 |
|---|---|---|
| Expo SDK 58 minimum Node.js: 22.13.x | https://docs.expo.dev/versions/v58.0.0/ (SDK version table, "Minimum Node.js version") | Yes |
| `npm test` executes `.ts` files with `node --test` (type stripping enabled by default) | `package.json` `test` script; Node ≥ 22.18 | Yes |
| README states "Node 20 or above" | `README.md:55` | Inaccurate — Node 20 is below both requirements above |

Decision: the Node.js version is pinned in `.nvmrc` (`24.12.0`) — the version used for this baseline — and CI reads it with `node-version-file`.

## 2. Dependency installation

Command: `npm ci` (installs exactly what `package-lock.json` specifies; never rewrites the lockfile).

| Check | Result |
|---|---|
| `npm ci` exit code | 0 — 821 packages added in ~2 min |
| `git diff --exit-code -- package.json package-lock.json` | No changes — install is reproducible from the committed lockfile |
| Warnings | `eslint@9.39.5` reported as no longer supported |
| `npm audit --omit=dev` | 13 advisories (1 critical, 3 high, 9 moderate). Critical: `cross-spawn` 7.0.0–7.1.0 (Windows-specific command injection). High: `ws`, `zod` (via `@expo/cli`). Recorded only — no `npm audit fix` was run. |

## 3. Baseline quality checks (run locally, each independently)

| ID | Command | Exit code | Status | Notes |
|---|---|---|---|---|
| CI-TC | `npm run typecheck` (`tsc --noEmit`) | 0 | PASS | No type errors |
| CI-LINT | `npm run lint` (`expo lint`) | 0 | PASS | No lint errors or warnings printed |
| CI-DOC | `npx expo-doctor` (1.21.9) | 1 | **FAIL** | 19/20 checks passed; "Check that packages match versions required by installed Expo SDK" failed |
| CI-DEP | `CI=1 npx expo install --check` | 1 | **FAIL** | Same 22 packages as CI-DOC |
| CI-UNIT | `npm test` | 0 | PASS | 33 tests, 10 suites, 0 failures |

### 3.1 expo-doctor finding (verbatim summary)

```
19/20 checks passed. 1 checks failed. Possible issues detected:
✖ Check that packages match versions required by installed Expo SDK
22 packages out of date.
```

Minor version mismatches:

| Package | Expected | Found |
|---|---|---|
| expo | ~58.1.2 | 58.0.20 |
| react-native-safe-area-context | ~5.11.1 | 5.10.1 |
| react-native-screens | ~4.31.0 | 4.30.0 |

Patch version mismatches: `expo-blur`, `expo-constants`, `expo-dev-client`, `expo-file-system`, `expo-font`, `expo-glass-effect`, `expo-haptics`, `expo-image`, `expo-image-manipulator`, `expo-linear-gradient`, `expo-linking`, `expo-location`, `expo-router`, `expo-secure-store`, `expo-splash-screen`, `expo-status-bar`, `expo-symbols`, `expo-system-ui`, and `react-native` (expected 0.88.2, found 0.88.0).

Reproduced in a second run (`evidence/phase-1/expo-doctor-run2.log`, exit code 1, identical package table). Draft issue: [QA-001](issues/QA-001-expo-sdk-dependency-drift.md). The npm audit results are documented separately in [npm-audit-findings.md](npm-audit-findings.md).

Interpretation:
- This is a genuine finding, not a CI configuration problem. Resolving it requires a dependency update (`npx expo install --fix`) that changes `package.json` and `package-lock.json`; that is a team decision and is **not** done in Phase 1.
- expo-doctor compares the installed versions with the versions Expo *currently* recommends for SDK 58. The result can therefore change over time without any repository change. The tool version is pinned in CI to reduce, but not eliminate, this variance.
- Classification: candidate issue (dependency drift), to be drafted in Phase 6 with the evidence above.

## 4. Changes made in Phase 1

| File | Change | Purpose |
|---|---|---|
| `.github/workflows/ci.yml` | New | Runs typecheck, lint, Expo Doctor and unit tests on every pull request and on pushes to `main` |
| `.nvmrc` | New (`24.12.0`) | Single source of truth for the Node.js version used locally and in CI |
| `.gitignore` | +1 line: `modules/*/android/.gradle/` | Ignores the Gradle cache of local Expo modules. The existing directory was **not** deleted. Verified with `git check-ignore -v`. |
| `docs/qa/phase-1-baseline.md` | New | This report |
| `docs/qa/issues/QA-001-expo-sdk-dependency-drift.md` | New | GitHub Issue draft for the Expo Doctor finding (not published) |
| `docs/qa/npm-audit-findings.md` | New | `npm audit` findings, recorded without applying fixes |
| `docs/qa/evidence/phase-1/*.log` | New (10 files) | Unmodified command output used as evidence |

No application source, migration, dependency or teammate branch was modified. Nothing was committed or pushed.

### 4.1 Workflow design

- One `checks` job with a matrix over `typecheck`, `lint`, `expo-doctor`, `unit-tests` and `fail-fast: false`: every check runs to completion and is reported as its own status check, even if another fails.
- Each matrix job runs `npm ci` and then `git diff --exit-code -- package.json package-lock.json`, so a non-reproducible install fails the job.
- Tool versions (`node`, `npm`, `expo`) are printed in every job for traceability.
- `permissions: contents: read`; `persist-credentials: false` on checkout; no secrets; no `pull_request_target`; no build, deploy or EAS steps; no `continue-on-error` or `|| true`.
- Static validation: the workflow was parsed with `js-yaml` (already present in `node_modules`); the parse succeeded and confirmed the triggers, permissions, matrix and the absence of `continue-on-error`, `secrets.` and `|| true`.

### 4.2 Expected first CI run

Based on the local baseline, the first pull request is expected to show `typecheck`, `lint` and `unit-tests` passing and `expo-doctor` failing. This expectation is **not** a result: CI-on-GitHub is `NOT EXECUTED` until a branch is pushed and a pull request is opened, which requires approval.

## 5. Requirement status after Phase 1

| Requirement | Status | Reason |
|---|---|---|
| Task 2 — CI runs typecheck, lint, Expo Doctor on every PR | **VERIFIED** (updated after this baseline) | Executed on PR #6, run 48577077015 — see [phase-1-ci-verification.md](phase-1-ci-verification.md). The Expo Doctor FAIL remains open as [QA-001](issues/QA-001-expo-sdk-dependency-drift.md). |
| Task 3–7 | Incomplete — NOT EXECUTED | Out of Phase 1 scope |

## 6. Evidence

Unmodified logs of every command above are stored in [`evidence/phase-1/`](evidence/phase-1/): `npm-ci.log`, `typecheck.log`, `lint.log`, `expo-doctor.log`, `expo-doctor-run2.log`, `expo-install-check.log`, `unit-tests.log`, `npm-audit-prod.log`, `npm-audit-all.log`, `expo-cli-version.log`. They were scanned for JWTs, Supabase/Mapbox/Anthropic keys, e-mail addresses and local home paths before being stored; none were found.
