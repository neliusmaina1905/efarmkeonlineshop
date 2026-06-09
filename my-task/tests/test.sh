#!/usr/bin/env bash
set -euo pipefail

LOG_DIR="/logs/verifier"
mkdir -p "$LOG_DIR"

STDOUT_LOG="$LOG_DIR/run-script-stdout.txt"
STDERR_LOG="$LOG_DIR/run-script-stderr.txt"
OUTPUT_JSON="$LOG_DIR/output.json"
REWARD_FILE="$LOG_DIR/reward.txt"

echo 0 > "$REWARD_FILE"

echo "Applying test_patch from config.json"

python3 - <<'PY'
import json
import subprocess
from pathlib import Path

config = json.loads(Path("/tests/config.json").read_text())
patch = config.get("test_patch", "")

if not isinstance(patch, str) or not patch.strip():
    print("ERROR: test_patch is empty or not a string")
    raise SystemExit(1)

# Make sure we never apply a stale copy of the test file from a previous run.
subprocess.run(
    ["git", "checkout", "--", "tests/auction_farmer_payout_source.test.js"],
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)
subprocess.run(
    ["rm", "-f", "tests/auction_farmer_payout_source.test.js"],
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)

check = subprocess.run(
    ["git", "apply", "--check", "-"],
    input=patch,
    text=True,
    stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,
)

if check.returncode != 0:
    print(check.stdout)
    print(check.stderr)
    raise SystemExit(check.returncode)

apply = subprocess.run(
    ["git", "apply", "--whitespace=nowarn", "-"],
    input=patch,
    text=True,
    stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,
)

if apply.returncode != 0:
    print(apply.stdout)
    print(apply.stderr)
    raise SystemExit(apply.returncode)
PY

set +e
bash /tests/run_script.sh tests/auction_farmer_payout_source.test.js >"$STDOUT_LOG" 2>"$STDERR_LOG"
set -e

cat "$STDOUT_LOG"
cat "$STDERR_LOG" >&2

python3 /tests/parser.py "$STDOUT_LOG" "$STDERR_LOG" "$OUTPUT_JSON"

python3 - <<'PY'
import json
from pathlib import Path

config = json.loads(Path("/tests/config.json").read_text())
raw = json.loads(Path("/logs/verifier/output.json").read_text())

results = raw.get("tests", []) if isinstance(raw, dict) else raw

required = list(config["fail_to_pass"]) + list(config["pass_to_pass"])
status_by_name = {item.get("name"): item.get("status") for item in results}

passed = [name for name in required if status_by_name.get(name) == "passed"]
missing = [name for name in required if name not in status_by_name]
failed = [
    name for name in required
    if name in status_by_name and status_by_name.get(name) != "passed"
]

print(f"Required tests: {len(required)}")
print(f"Passed tests: {len(passed)}")
print(f"Required tests that passed: {len(passed)}")

if missing:
    print("Missing tests:", missing)

if failed:
    print("Failed tests:", failed)

reward = 1 if len(passed) == len(required) else 0
Path("/logs/verifier/reward.txt").write_text(str(reward))

if reward == 1:
    print("RESULT: PASSED")
else:
    print("RESULT: FAILED")

raise SystemExit(0 if reward == 1 else 1)
PY
