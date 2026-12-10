# [QA-001] Expo Doctor fails: 22 dependencies do not match the versions expected by Expo SDK 58

> **Status: FINAL DRAFT — not published.** The evidence (local and GitHub Actions) is complete. Still pending: approval to publish. The finding is **unresolved** and remains open.

| Field | Value |
|---|---|
| Classification | Confirmed defect (dependency / configuration) |
| Related requirement | Task 2 — CI must run Expo Doctor on every pull request; general SDK 58 compatibility (`AGENTS.md`: "`npx expo install --fix` — fix incompatible package versions") |
| Severity | **Medium** — see rationale below |
| Reproducibility | Always: 4/4 `expo-doctor` runs (3 local on macOS, 1 in GitHub Actions on Ubuntu) and 2/2 `expo install --check` runs (2026-12-10 and 2026-12-11; identical 22-package list) (see Evidence) |
| Labels (proposed) | `bug`, `dependencies`, `qa` |

## Description

`npx expo-doctor` reports that 22 installed packages do not match the versions Expo currently expects for the installed SDK (58). `npx expo install --check` reports the same 22 packages and exits with a non-zero code in CI mode. Typecheck, lint and unit tests pass, so the drift has no visible effect on static checks. Its runtime effect has **not** been tested.

## Environment

| Item | Value |
|---|---|
| Commit | `06bbefcc61be7da0199076a1061b015d1d5fe87f` (`main`); also reproduced on `d006cb348104c4bf2fa46d38fce0ee670ee0eb65` (PR #6, which changes no dependencies) |
| OS | macOS (Darwin 24.6.0); GitHub Actions `ubuntu-26.04` |
| Node.js / npm | v24.12.0 / 11.6.2 |
| Expo (lockfile) / Expo CLI | 58.0.20 / 58.1.16 |
| expo-doctor | 1.21.9 |
| Install method | `npm ci` from the committed `package-lock.json` (lockfile unchanged afterwards) |

## Preconditions

- Clean checkout of the commit above.
- Node.js ≥ 22.13 (Expo SDK 58 minimum).
- Network access, because expo-doctor fetches the recommended versions from Expo.

## Steps to reproduce

1. `npm ci`
2. `npx expo-doctor@1.21.9`
3. `CI=1 npx expo install --check`

## Expected result

- `expo-doctor`: all checks pass (exit code 0).
- `expo install --check`: no outdated packages (exit code 0).

## Actual result

- `expo-doctor`: **exit code 1** — `19/20 checks passed. 1 checks failed.` Failed check: *"Check that packages match versions required by installed Expo SDK"* — `22 packages out of date.`
- `expo install --check`: **exit code 1** — `Found outdated dependencies` (same 22 packages).

Minor version mismatches:

| Package | Expected | Found |
|---|---|---|
| expo | ~58.1.2 | 58.0.20 |
| react-native-safe-area-context | ~5.11.1 | 5.10.1 |
| react-native-screens | ~4.31.0 | 4.30.0 |

Patch version mismatches:

| Package | Expected | Found |
|---|---|---|
| expo-blur | ~58.0.6 | 58.0.5 |
| expo-constants | ~58.0.16 | 58.0.13 |
| expo-dev-client | ~58.0.22 | 58.0.16 |
| expo-file-system | ~58.0.17 | 58.0.12 |
| expo-font | ~58.0.12 | 58.0.10 |
| expo-glass-effect | ~58.0.6 | 58.0.5 |
| expo-haptics | ~58.0.8 | 58.0.7 |
| expo-image | ~58.0.19 | 58.0.17 |
| expo-image-manipulator | ~58.0.16 | 58.0.15 |
| expo-linear-gradient | ~58.0.4 | 58.0.3 |
| expo-linking | ~58.0.17 | 58.0.14 |
| expo-location | ~58.0.24 | 58.0.19 |
| expo-router | ~58.0.35 | 58.0.27 |
| expo-secure-store | ~58.0.4 | 58.0.2 |
| expo-splash-screen | ~58.0.15 | 58.0.11 |
| expo-status-bar | ~58.0.6 | 58.0.4 |
| expo-symbols | ~58.0.5 | 58.0.4 |
| expo-system-ui | ~58.0.7 | 58.0.6 |
| react-native | 0.88.2 | 0.88.0 |

## Severity rationale

- **Not Critical/High:** typecheck, lint and all 33 unit tests pass on the same install, and no runtime failure has been observed.
- **Not Low:**
  - The Expo Doctor CI check, a mandatory assignment requirement, will fail on every pull request until this is resolved.
  - Expo states that the project "may not work correctly until you install the expected versions".
  - The mismatches include native packages (`react-native`, `react-native-screens`, `expo-dev-client`), which matters for the pending iOS/Android development builds.
- `npm ci` always installs the exact versions recorded in `package-lock.json`, so the drift persists until the manifest and lockfile are updated. Several packages are also pinned to exact versions in `package.json` (for example `expo-file-system`, `expo-image-manipulator`, `expo-image-picker`), so even `npm install` would not move them to newer patch releases.

## Suggested resolution (for the team to decide — not applied by QA)

- Run `npx expo install --fix` on a dedicated branch.
- Review the resulting `package.json` and `package-lock.json` diff.
- Rebuild the development client (native packages change).
- Re-run typecheck, lint, unit tests and Expo Doctor.
- If a package is intentionally held back, document it in `expo.install.exclude` with a reason, rather than ignoring the check.

## Notes and limitations

- expo-doctor compares the installed versions with the versions Expo recommends **at the time of the run**. The list can grow as Expo publishes new SDK 58 patches, even without repository changes.
- Runtime impact on iOS and Android: **NOT EXECUTED**.

## Evidence (genuine, unmodified logs)

- **GitHub Actions** (Ubuntu runner, Node.js v24.12.0, npm 11.6.2): the `expo-doctor` job failed with exit code 1 and the same 22-package table.
  - PR: https://github.com/ardakocadoru/Hoodwell/pull/6
  - Run: https://github.com/ardakocadoru/Hoodwell/actions/runs/48577077015
  - Job: https://github.com/ardakocadoru/Hoodwell/actions/runs/48577077015/job/149260371912
  - Log: `docs/qa/evidence/phase-1/ci-expo-doctor-job.log`
  - In the same run, `typecheck`, `lint` and `unit-tests` (33/33) passed.
- `docs/qa/evidence/phase-1/expo-doctor.log` — local run 1, exit code 1
- `docs/qa/evidence/phase-1/expo-doctor-run2.log` — local run 2, exit code 1, identical package table
- `docs/qa/evidence/phase-1/expo-install-check.log` — `CI=1 npx expo install --check`, exit code 1
- `docs/qa/evidence/phase-1/npm-ci.log` — installation from the lockfile
- `docs/qa/evidence/defects/QA-001-expo-doctor-rerun.log` — final-delivery re-run on 2026-12-11: `expo-doctor` exit code 1 (`22 packages out of date.`), `expo install --check` exit code 1 (same 22 packages)
- Screenshot: `docs/qa/evidence/defects/QA-001-expo-doctor-terminal-screenshot.png`. A genuine terminal screenshot taken by the tester on 2026-12-11 (command finished at 00:34:19; file captured at 00:35:20). It shows `22 packages out of date.` and `1 check failed, indicating possible issues with the project.` It was cropped to the terminal panel only, to leave out the unrelated editor content; nothing else was changed. The `19/20 checks passed` line had scrolled above the visible area and appears in `QA-001-expo-doctor-rerun.log`.
