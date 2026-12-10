# CI Action Versions — Node.js 20 Deprecation

| Field | Value |
|---|---|
| Date (UTC) | 2026-12-10 |
| Trigger | Warning annotation in run [48577077015](https://github.com/ardakocadoru/Hoodwell/actions/runs/48577077015) |
| Status | **Approved and applied** in `.github/workflows/ci.yml` (2026-12-10). Both SHAs were re-verified before applying: each equals the commit of the stable, non-prerelease release tag and uses `runs.using: node24`. The CI verification of this change is recorded in [phase-1-ci-verification.md](phase-1-ci-verification.md). |

## 1. Observed warning (verbatim, all four jobs)

> Node.js 20 is deprecated. The following actions target Node.js 20 but are being forced to run on Node.js 24: actions/checkout@v4, actions/setup-node@v4. For more information see: https://github.blog/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/

- This concerns the **runtime of the actions themselves** (the JavaScript that implements `checkout` and `setup-node`).
- It is unrelated to the project's Node.js version. That version is `.nvmrc` = 24.12.0 and is installed by `setup-node`.
- Resolved action commits in the run: `actions/checkout@v4` → `11d5960a…`, `actions/setup-node@v4` → `49933ea5…`.
- Runner version: 2.338.2.

## 2. Official sources

GitHub changelog, "Deprecation of Node 20 on GitHub Actions runners" (now served from https://blog.github.com/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/):
- "Beginning on June 16th, 2026, runners will begin using Node24 by default."
- Opt-out via `ACTIONS_ALLOW_USE_UNSECURE_NODE_VERSION=true` "will only work until we upgrade the runner and remove Node20 on September 23rd, 2026."
- Recommendation to workflow authors: "Update your workflows with latest versions of the actions that run on Node24."

Release data from the official repositories (GitHub API, `action.yml` `runs.using`):

| Action | Major | Runtime | Latest release |
|---|---|---|---|
| actions/checkout | v4 (current) | node20 | v4.4.0 |
| actions/checkout | v5 / v6 / **v7** | node24 | **v7.0.1** (2026-07-20), commit `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| actions/setup-node | v4 (current) | node20 | — |
| actions/setup-node | v5 / v6 / **v7** | node24 | **v7.2.0** (2026-12-02), commit `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |

## 3. Breaking changes between v4 and v7, and their impact on this workflow

| Version | Change (from official README release notes) | Impact on `ci.yml` |
|---|---|---|
| checkout v5 | node24 runtime; requires Actions Runner ≥ v2.327.1 | None. GitHub-hosted runner is 2.338.2. |
| checkout v6 | `persist-credentials` stores credentials in a separate file under `$RUNNER_TEMP` | None. We set `persist-credentials: false`. |
| checkout v7 | Refuses to check out fork PR code for `pull_request_target` / `workflow_run` by default | None. We use `pull_request` only. |
| setup-node v5 | node24 runtime; caching enabled by default when a package manager is detected | None. We already set `cache: npm` explicitly. |
| setup-node v6 | Automatic npm caching when `packageManager` is set; `always-auth` input removed | None. `always-auth` is not used. |
| setup-node v7 | Dummy `NODE_AUTH_TOKEN` fallback removed (affects `registry-url` users) | None. `registry-url` is not used. |

## 4. Recommendation

Upgrade both actions to the latest major, **pinned to the full commit SHA** with the version in a comment. Pinning to an immutable SHA is GitHub's security-hardening recommendation for third-party actions and prevents a moved tag from changing what runs.

```yaml
      - name: Check out repository
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false

      - name: Set up Node.js
        uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version-file: .nvmrc
          cache: npm
```

- **Alternative:** use the major tags `@v7` instead of SHAs. That is simpler, but less reproducible.
- **Verification after the change:**
  - The next PR run shows no Node.js 20 annotation.
  - The four jobs report the same results as run 48577077015: typecheck, lint and unit-tests pass; expo-doctor fails until QA-001 is resolved.
