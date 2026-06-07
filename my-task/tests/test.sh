#!/bin/bash
# Orchestrator: run the selected Jest test file and print the normalized
# {test_name: STATUS} JSON produced by parser.py. Works regardless of whether the
# reference solution has been applied (nop -> failures, oracle -> all pass).
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEST_FILE="${1:-__tests__/auctionReservationOwnership.test.js}"

bash "$HERE/run_script.sh" "$TEST_FILE" | python3 "$HERE/parser.py"
