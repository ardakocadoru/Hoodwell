#!/usr/bin/env bash
# Displays the already-captured, verified evidence for one defect so the tester
# can take a terminal screenshot. It re-runs no tests and touches no database.
#   bash scripts/qa/show-defect-evidence.sh QA-002|QA-003|QA-004|QA-005
set -euo pipefail
cd "$(dirname "$0")/../.."
D=docs/qa/evidence/defects

banner() {
  clear 2>/dev/null || true
  printf '\033[1;36m%s\033[0m\n' "$1"
  printf '\033[2m%s\033[0m\n\n' "Repo commit $(git rev-parse --short HEAD) on $(git rev-parse --abbrev-ref HEAD) | evidence: $2"
}

case "${1:-}" in
  QA-002)
    banner "[QA-002] Duplicate detection never groups reports 24.5-35 m apart" "$D/QA-002-query-result.log"
    grep -v '^#' "$D/QA-002-query-result.log" | grep -vE '^(BEGIN|ROLLBACK|DELETE [0-9]+|INSERT 0 1)$' | sed '/^$/N;/^\n$/D'
    ;;
  QA-003)
    banner "[QA-003] Different issues merged as duplicates when they share generic words" "$D/QA-003-query-result.log"
    grep -v '^#' "$D/QA-003-query-result.log" | grep -vE '^(BEGIN|ROLLBACK|DELETE [0-9]+|INSERT 0 1)$' | sed '/^$/N;/^\n$/D'
    ;;
  QA-004)
    banner "[QA-004] Upper-case \"I\" lowered to \"ı\": case-only differences get 0 text overlap" "$D/QA-004-query-result.log"
    grep -v '^#' "$D/QA-004-query-result.log" | grep -vE '^(BEGIN|ROLLBACK|DELETE [0-9]+|INSERT 0 1)$' | sed '/^$/N;/^\n$/D'
    ;;
  QA-005)
    banner "[QA-005] README lists 4 of 12 migrations and an outdated Node.js requirement" "README.md, supabase/migrations/"
    echo '$ grep -n "Node.js" README.md'
    grep -n "Node.js" README.md | head -3
    echo
    echo '$ sed -n 217,223p README.md   # SQL files the README tells you to run'
    sed -n 217,223p README.md | nl -v217 -ba
    echo
    echo '$ ls supabase/migrations'
    ls supabase/migrations | paste - - -
    echo
    echo '$ node -p "require(\"./node_modules/expo/package.json\").engines.node"'
    node -p 'require("./node_modules/expo/package.json").engines.node'
    ;;
  *)
    echo "usage: $0 QA-002|QA-003|QA-004|QA-005" >&2
    exit 2
    ;;
esac
