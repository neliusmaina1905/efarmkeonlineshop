#!/usr/bin/env bash
set -euo pipefail

# Reference solution for the transport hub routing task.
#
# It adds a single canonical transport-quote function, computeTransportPlan, to
# lib/getNearestHub.js. The function combines the hub routing data with the
# documented pricing model (per-goat within three hops, per-lorry beyond) so the
# whole app can quote transport from one place instead of re-deriving it inline.
# Existing exports (getNearestHub, minGoatsByHops, transportCostByHops) are left
# unchanged.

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

cd_repo

python3 - <<'PY'
from pathlib import Path

target = Path("lib/getNearestHub.js")
source = target.read_text(encoding="utf-8")

addition = '''
// Transport pricing schedule (single source of truth for a quote).
const PER_GOAT_COST = 300
const PER_LORRY_COST = 40000
const LORRY_CAPACITY = 100

// Build the canonical transport quote for a delivery county and goat count.
// Routes within three hops are billed per goat; routes four or more hops out
// (including unroutable/unknown counties) are billed per lorry, rounded up.
export function computeTransportPlan({ county, totalGoats } = {}) {
  const qty = Math.max(0, Number(totalGoats) || 0)
  const hub = getNearestHub(county)
  const hops = hub.hops

  const minRequired = hops === 0 ? 1 : 25
  const billsPerLorry = !(hops <= 3)
  const lorries = billsPerLorry ? Math.ceil(qty / LORRY_CAPACITY) : 0
  const transportCost = billsPerLorry
    ? lorries * PER_LORRY_COST
    : PER_GOAT_COST * qty

  return {
    county: hub.county,
    hops,
    minRequired,
    lorries,
    transportCost,
    minMet: qty >= minRequired,
  }
}
'''

if "computeTransportPlan" in source:
    raise SystemExit("computeTransportPlan already present; nothing to do")

if not source.endswith("\n"):
    source += "\n"

target.write_text(source + addition, encoding="utf-8")
print("patched", target)
PY
