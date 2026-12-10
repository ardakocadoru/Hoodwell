# Phase 2 — Environment Setup for Role-Based Authorization Testing

| Field | Value |
|---|---|
| Date (UTC) | 2026-12-10 |
| Purpose | Prepare an **isolated, local** Supabase stack to test the four mandatory authorization scenarios (Task 3) |
| Status | Prerequisites documented. **No tools installed yet.** |

## 1. Current machine state (checked 2026-12-10, read-only)

| Tool | Status | Version / note | Needed for |
|---|---|---|---|
| macOS / CPU / RAM / free disk | OK | macOS 15.7.7, Apple M2 (arm64), 16 GB RAM, 195 GiB free | Supabase recommends ≥ 7 GB RAM for the full local stack |
| Homebrew | Installed | 7.0.15 | Installing the tools below |
| Node.js / npm | Installed | v24.12.0 / 11.6.2 | Storage and signed-URL integration tests (`node --test`) |
| `psql` | Installed | PostgreSQL 18.3 client | Optional local inspection; may **only** point to `127.0.0.1:54322` |
| Docker CLI / container runtime | **Missing** | No `docker`, no Docker.app, no OrbStack, Colima or Podman | `supabase start` |
| Supabase CLI | **Missing** | — | Local stack, `db reset`, `test db` |
| `pg_prove` | Missing (**not required**) | `supabase test db` runs `pg_prove` inside a container | — |
| Maestro, Android SDK (`adb`, `emulator`) | Missing | Not needed in Phase 2 | Phases 4–5 |
| Java | Installed | OpenJDK 21.0.13 | Phase 5 (Android); compatibility to be checked then |

## 2. Isolation rules (mandatory)

1. Only the local stack started by `supabase start` is used: API `http://127.0.0.1:54321`, Postgres `127.0.0.1:54322`.
2. **Never** run `supabase login`, `supabase link`, `supabase db push`, `supabase test db --linked` or `--db-url` with a remote host, or any command with `--remote`.
3. The team's `.env` is never read or modified. Local keys go to `.env.test.local`, which is already git-ignored by the `.env*.local` rule.
4. Every test file starts with a guard that aborts unless the target is local:
   - SQL: server port 54322.
   - Node: URL host `127.0.0.1` or `localhost`.
5. Only seed accounts and synthetic data are used; the local database is disposable.
6. The push job from migration 0009 (`cron.schedule('hoodwell-push', '* * * * *', …)`, which posts to `https://exp.host/--/api/v2/push/send`) is unscheduled locally after every reset. The seed contains no push tokens, so no request would be sent anyway; unscheduling makes this explicit.

## 3. Installation steps (performed by the tester)

### Step 1 — Container runtime (choose one)

Supabase's documentation states: "On macOS, we recommend OrbStack instead of Docker Desktop." Docker Desktop is also supported. Both provide the `docker` CLI that the Supabase CLI needs.

**Option A — OrbStack (recommended by Supabase for macOS)**
```bash
brew install --cask orbstack
open -a OrbStack          # first launch completes the setup
```

**Option B — Docker Desktop**
```bash
brew install --cask docker-desktop   # Homebrew cask (4.102.0 on 2026-12-10); or the Apple-silicon .dmg from https://www.docker.com/products/docker-desktop/
open -a Docker
```
In Docker Desktop → Settings → Resources, allow at least 7 GB of memory.

Verify (both options):
```bash
docker --version
docker info --format '{{.ServerVersion}}'   # must print a version, not an error
docker run --rm hello-world                 # optional smoke test
```

### Step 2 — Supabase CLI (system tool, not a project dependency)
```bash
brew tap supabase/tap               # Homebrew requires the official Supabase tap to be added explicitly
brew install supabase/tap/supabase
supabase --version
```
The CLI is deliberately **not** added as an npm devDependency, because that would modify `package.json` and `package-lock.json`.

### Step 3 — Report back

Share the output of:
```bash
docker --version && docker info --format '{{.ServerVersion}}' && supabase --version
```

## 4. Steps after approval (executed in Phase 2, documented here for transparency)

| # | Command | What it does | Expected |
|---|---|---|---|
| 1 | `supabase init` | Creates the local CLI configuration in `supabase/` (the file name depends on the CLI version: `config.toml` or `config.jsonc`). Local files only; no login, no linking. Existing migrations, seed and tests are untouched. | One new config file; review before commit |
| 2 | `supabase start` | Pulls the Supabase images (several GB on first run) and starts Postgres, Auth, Storage, PostgREST, Realtime and Studio in containers | Prints local URLs and keys |
| 3 | `supabase status -o env > .env.test.local` | Exports local URL and keys for the Node integration tests | The file stays git-ignored. Verify with `git check-ignore .env.test.local`. |
| 4 | `supabase db reset` | Recreates the local database and applies migrations 0001–0012, then `supabase/seed.sql` | All migrations apply. **Not yet verified:** 0009 (`pg_cron`, `pg_net`) and 0012 (moves `pg_net` to `extensions`) are first-run risks. |
| 5 | `psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -c "select cron.unschedule('hoodwell-push');"` | Disables the per-minute push job locally | Returns `t` |
| 6 | `supabase test db supabase/tests/rls` | Runs only the new pgTAP authorization tests with `pg_prove` in a container | TAP output. Path-argument behaviour to be confirmed on first run. |
| 7 | `npm run test:integration` (to be added) | Runs Storage and signed-URL tests against `127.0.0.1:54321` | `node --test` output |
| 8 | `supabase stop --no-backup` | Stops the stack and discards local data | Clean teardown |

- **Why step 6 passes a path:** the existing `supabase/tests/0006–0010_acceptance.sql` files are manual scripts that end with `raise exception` on purpose. They are not pgTAP tests and would fail if `pg_prove` picked them up.
- **New files to be created in Phase 2:**
  - the CLI config from step 1
  - `supabase/tests/rls/*.test.sql`
  - `tests/integration/{guard,storage,signed-urls}.test.ts`
  - a `test:integration` script in `package.json` (script only, no dependency change)
  - result documentation in `docs/qa/`

## 5. Phase 2 entry criteria

- [ ] `docker info` succeeds
- [ ] `supabase --version` prints a version
- [ ] Approval to create the Supabase CLI config and the test files
- [ ] Confirmation that no `supabase login` or `link` has been performed in this repository
