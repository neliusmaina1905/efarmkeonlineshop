#!/usr/bin/env bash
# Harness entrypoint. Applies the test patch, runs the language runner, parses
# its output, checks that every fail_to_pass and pass_to_pass test passed, and
# writes 1/0 to /logs/verifier/reward.txt.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="${REPO_ROOT:-$(git rev-parse --show-toplevel 2>/dev/null || echo "$HERE/..")}"
CONFIG="$HERE/config.json"

mkdir -p /logs/verifier 2>/dev/null || true
REWARD_FILE="${REWARD_FILE:-/logs/verifier/reward.txt}"

cd "$REPO_ROOT"

# Apply the test patch (adds the behavioral test file) if it isn't there yet.
TEST_FILE="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["selected_test_files_to_run"][0])' "$CONFIG")"
if [ ! -f "$TEST_FILE" ]; then
  python3 -c 'import json,sys; sys.stdout.write(json.load(open(sys.argv[1]))["test_patch"])' "$CONFIG" | git apply -
fi

# Run the language runner and capture stdout.
RAW="$(bash "$HERE/run_script.sh" 2>/dev/null)"

# Parse into JSON records and decide pass/fail against the contract.
echo "$RAW" | python3 "$HERE/parser.py" > /tmp/parsed_results.json

PASS=$(python3 - "$CONFIG" /tmp/parsed_results.json <<'PY'
import json, sys
cfg = json.load(open(sys.argv[1]))
results = {r["name"]: r["status"] for r in json.load(open(sys.argv[2]))}
required = list(cfg.get("fail_to_pass", [])) + list(cfg.get("pass_to_pass", []))
ok = all(results.get(name) == "passed" for name in required)
print("1" if ok else "0")
PY
)

echo "$PASS" > "$REWARD_FILE"
echo "reward=$PASS"
[ "$PASS" = "1" ]
