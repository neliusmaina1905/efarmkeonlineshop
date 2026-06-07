#!/bin/bash
# Runs the project's Jest suite (optionally a selected subset) and prints Jest's
# verbose result tree to stdout for parser.py. Output is forced to plain (no color)
# so the ✓/✕/○ symbols and indentation the parser relies on are not wrapped in ANSI
# escapes. Never hard-fails: the verifier judges success from the parsed results.
set -uo pipefail

# Force deterministic, colorless, single-worker output.
export CI=true
export FORCE_COLOR=0
export NO_COLOR=1

cd /app 2>/dev/null || cd /testbed 2>/dev/null || true

JEST_FLAGS=(--verbose --silent --runInBand --colors=false --forceExit)

run_all_tests() {
  echo "Running all tests..."
  npx jest "${JEST_FLAGS[@]}" 2>&1 || true
}

run_selected_tests() {
  local test_files=("$@")
  echo "Running selected tests: ${test_files[*]}"
  npx jest "${JEST_FLAGS[@]}" "${test_files[@]}" 2>&1 || true
}

if [ "$#" -eq 0 ]; then
  run_all_tests
  exit 0
fi

# Accept either a single comma-separated argument or multiple file arguments.
if [[ "$1" == *","* ]]; then
  IFS=',' read -r -a TEST_FILES <<< "$1"
else
  TEST_FILES=("$@")
fi

run_selected_tests "${TEST_FILES[@]}"
exit 0
