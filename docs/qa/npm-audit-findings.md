# npm audit Findings — Phase 1 Baseline

| Field | Value |
|---|---|
| Date (UTC) | 2026-12-10 |
| Commit | `06bbefcc61be7da0199076a1061b015d1d5fe87f` |
| Node.js / npm | v24.12.0 / 11.6.2 |
| Commands | `npm audit --omit=dev` (production dependency tree) and `npm audit` (full tree) |
| Evidence | `evidence/phase-1/npm-audit-prod.log`, `evidence/phase-1/npm-audit-all.log` |
| Action taken | **None.** No `npm audit fix` and no dependency changes. Recorded for review only. |

## 1. Summary

| Scope | Critical | High | Moderate | Low | Total |
|---|---|---|---|---|---|
| Production tree (`--omit=dev`) | 1 | 3 | 9 | 0 | 13 |
| Full tree (incl. dev) | 1 | 3 | 14 | 0 | 18 |

The 5 extra moderate findings in the full tree come from the `@typescript-eslint/*` packages, which are linting tools and never shipped. `npm audit` exits with code 1 in both cases.

"Production tree" here means npm's dependency classification. In a React Native app, many of these packages are **build-time tooling** (Expo CLI, Metro, minifier) that runs on the developer's or CI machine and is not bundled into the mobile app. Bundle inclusion has **not** been verified per package; the "Likely context" column is an assessment, not a test result.

## 2. Findings (production tree)

| Severity | Package (installed) | Advisory | Introduced via | Likely context | `npm audit` fix |
|---|---|---|---|---|---|
| Critical | cross-spawn 7.0.6 | GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f — command/argument injection **on Windows** | tooling (Expo CLI and related) | Developer/CI machine; CI runs on Linux | Non-breaking fix available |
| High | ws 7.5.13, 8.22.0 | GHSA-37g9-w4hg-h9qr — memory-exhaustion DoS via pong responses | React Native dev server / Expo CLI | Development server | Non-breaking fix available |
| High | zod 3.25.76 | GHSA-mrhx-c7xc-m3w5 — memory exhaustion on oversized collections | `@expo/cli` | Tooling | Non-breaking fix available |
| High | @expo/cli (bundled in `expo`) | Depends on vulnerable `zod` | `expo` | Tooling | Non-breaking fix available |
| Moderate | node-forge 1.4.2 | GHSA-6889-vf6x-f3g5, GHSA-w4xr-hqv8-ch44, GHSA-j8rw-jp99-435v, GHSA-6cv4-p8m7-4r25, GHSA-w73w-hhm4-q25p | tooling | Tooling | Non-breaking fix available |
| Moderate | terser 5.51.2 | GHSA-6jpm-p5cq-9q44 — input source-map content leak | `metro-minify-terser` | Build | Non-breaking fix available |
| Moderate | glob 13.0.6 | GHSA-3g3m-2fjr-6pw4, GHSA-qxr8-q827-836c, GHSA-c6wh-w8c3-cv3g | tooling | Tooling | Non-breaking fix available |
| Moderate | minimatch 10.2.6 (also 3.1.5) | GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 | `@expo/fingerprint`, tooling | Tooling | See §3 |
| Moderate | @expo/fingerprint | Depends on vulnerable `minimatch` | `expo` | Tooling | See §3 |
| Moderate | expo | Depends on vulnerable `@expo/fingerprint` | direct dependency | — | See §3 |
| Moderate | css-what 6.2.2 | GHSA-4x64-245j-54h4, GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff | `react-native-svg` → `css-select` | May be in the app bundle (SVG CSS parsing); not verified | See §3 |
| Moderate | css-select | Depends on vulnerable `css-what` | `react-native-svg` | As above | See §3 |
| Moderate | react-native-svg (direct) | Depends on vulnerable `css-select` | direct dependency | As above | See §3 |

## 3. Suggested "fixes" that must not be applied

For `expo`, `@expo/fingerprint`, `minimatch`, `react-native-svg`, `css-select` and `css-what`, `npm audit` proposes **semver-major downgrades** (`expo@52.0.49`, `react-native-svg@10.0.0`). Applying them (`npm audit fix --force`) would downgrade the Expo SDK from 58 to 52 and break the project. These are false remedies and must be rejected.

## 4. Assessment and recommendation

- No vulnerable code path in Hoodwell's own source was identified, and no exploitability analysis was performed. The findings are **potential risks, not confirmed defects**.
- The critical `cross-spawn` advisories affect Windows only. The CI runners are Linux, but team members developing on Windows would be in scope.
- Recommendation: first resolve [QA-001](issues/QA-001-expo-sdk-dependency-drift.md) (`npx expo install --fix`), because newer Expo SDK 58 patch releases may already pull in fixed transitive versions. Then re-run `npm audit` and decide on any remaining non-breaking `npm audit fix` together with the team, on a separate branch, with a full re-test.
- `npm audit` is intentionally **not** added as a blocking CI step in Phase 1. Advisory data changes daily, and a blocking audit would make unrelated pull requests fail unpredictably. Whether to add an informational audit job is a team decision.
- Separate observation: `npm ci` warned that `eslint@9.39.5` is "no longer supported". This is recorded only.
