#!/bin/bash
# Runs the behavioral harness with plain Node (no jest required). The handler is
# transpiled on the fly by the babel compiler that ships with `next`, which is a
# regular dependency installed from the committed lockfile.
set -e

cd_repo() {
  if [ -d /app/efarmerke ]; then
    cd /app/efarmerke
  elif [ -d /testbed ]; then
    cd /testbed
  elif [ -d /app ]; then
    cd /app
  else
    cd "$(pwd)"
  fi
}

run_all_tests() {
  echo "Running all tests..."
  cd_repo
  node tests/auction_farmer_payout_source.test.js 2>&1 || true
}

run_selected_tests() {
  local test_files=("$@")
  echo "Running selected tests: ${test_files[@]}"
  cd_repo

  local normalized=()
  for file in "${test_files[@]}"; do
    if [[ "$file" == /tests/* ]]; then
      normalized+=("tests/${file#/tests/}")
    else
      normalized+=("$file")
    fi
  done

  node "${normalized[@]}" 2>&1 || true
}

if [ $# -eq 0 ]; then
  run_all_tests
  exit $?
fi

if [[ "$1" == *,* ]]; then
  IFS=',' read -r -a TEST_FILES <<< "$1"
else
  TEST_FILES=("$@")
fi

run_selected_tests "${TEST_FILES[@]}"
