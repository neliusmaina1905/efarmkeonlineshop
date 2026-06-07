#!/bin/bash
# Runs the selected Jest test file inside the repo (/app) and emits the raw Jest
# JSON report to stdout. Human-readable Jest output is sent to a side log so stdout
# stays pure JSON for the parser.
set -uo pipefail

cd /app

TEST_FILE="${1:-__tests__/auctionReservationOwnership.test.js}"
REPORT="$(mktemp /tmp/jest_report.XXXXXX.json)"

# --runInBand keeps everything in one process (deterministic, no DB needed because the
# test mocks lib/mongodb and models/Product). We never fail the script here so the
# parser always runs on whatever Jest produced.
npx jest "$TEST_FILE" --runInBand --json --outputFile="$REPORT" \
  >/tmp/jest_human.log 2>&1 || true

# Surface the human log on stderr for debugging without polluting stdout JSON.
cat /tmp/jest_human.log >&2 || true

cat "$REPORT"
