#!/usr/bin/env bash
# Language test runner: execute the standalone behavioral harness with Node and
# emit its raw stdout (PASS <name> / FAIL <name> lines) for the parser.
set -uo pipefail

cd "${REPO_ROOT:-$(git rev-parse --show-toplevel 2>/dev/null || echo .)}"

node tests/auction_farmer_payout_report.test.js
exit 0
