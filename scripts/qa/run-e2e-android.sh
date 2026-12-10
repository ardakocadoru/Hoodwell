#!/usr/bin/env bash
# Runs the Maestro demo flow on a local Android emulator against the ISOLATED
# local Supabase stack. Never points at a shared or production database.
#
# Prerequisites: `supabase start` (local), Metro running (`npx expo start --dev-client --localhost`),
# a debug build installed (`npx expo run:android`), and .env.local with
# EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:54321 (the emulator's alias for the host).
#
# Usage: scripts/qa/run-e2e-android.sh [run-label]
set -euo pipefail

LABEL="${1:-run}"
DEVICE="${DEVICE:-emulator-5554}"
DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
OUT="docs/qa/evidence/phase-5/maestro-${LABEL}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17}"
export PATH="$HOME/.maestro/bin:$ANDROID_HOME/platform-tools:$PATH"

# Guard: the app must be configured for the local stack only.
if ! grep -Eq '^EXPO_PUBLIC_SUPABASE_URL=http://(10\.0\.2\.2|127\.0\.0\.1|localhost):54321$' .env.local; then
  echo "ABORT: .env.local does not point at the local Supabase stack" >&2
  exit 2
fi
# Guard: the database must contain only synthetic accounts.
foreign=$(psql "$DB_URL" -XAtc "select count(*) from auth.users where email not like '%@hoodwell.test'")
[ "$foreign" = "0" ] || { echo "ABORT: non-synthetic accounts found" >&2; exit 2; }

echo "== Resetting local database"
supabase db reset --local >/dev/null
psql "$DB_URL" -XAtc "select cron.unschedule('hoodwell-push')" >/dev/null

echo "== Preparing emulator"
adb -s "$DEVICE" reverse tcp:8081 tcp:8081 >/dev/null
adb -s "$DEVICE" emu geo fix 29.0538 41.1152 >/dev/null
curl -fs http://localhost:8081/status | grep -q packager-status:running || { echo "ABORT: Metro is not running" >&2; exit 2; }

mkdir -p "$OUT"
adb -s "$DEVICE" logcat -c
echo "== Running Maestro (output: $OUT)"
set +e
maestro --device "$DEVICE" test .maestro/demo-flow.yaml \
  --format junit --output "$OUT/junit.xml" \
  --test-output-dir "$OUT" 2>&1 | tee "$OUT/maestro-console.log"
status=${PIPESTATUS[0]}
set -e
adb -s "$DEVICE" logcat -d > "$OUT/logcat.txt"
echo "== Maestro exit code: $status"
exit "$status"
