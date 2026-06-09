# Reference plan

## Root cause

The transport quote is computed **inline** in `pages/admin/create-order.js` from
`getNearestHub(county).hops` plus the goat count, but `lib/getNearestHub.js`
exposes no function that produces that quote. The library's
`transportCostByHops(hops)` is quantity-blind (it returns a flat `300 / 7500 /
40000` per hop band) and does not match what is actually billed (`300 × goats`
within three hops, `ceil(goats / 100) × 40000` beyond). So any other caller that
needs a quote must re-derive the rules and will drift from the order screen.

The fix is to add one canonical quote function to the library and leave the
existing helpers untouched.

## Fix

Add a named export `computeTransportPlan({ county, totalGoats })` to
`lib/getNearestHub.js` that reuses `getNearestHub` for routing and applies the
documented pricing model:

\`\`\`js
const PER_GOAT_COST = 300
const PER_LORRY_COST = 40000
const LORRY_CAPACITY = 100

export function computeTransportPlan({ county, totalGoats } = {}) {
  const qty = Math.max(0, Number(totalGoats) || 0)
  const hub = getNearestHub(county)
  const hops = hub.hops

  const minRequired = hops === 0 ? 1 : 25
  const billsPerLorry = !(hops <= 3)         // hops > 3, and Infinity for unknown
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
\`\`\`

### Why each rule matters

- **`Math.max(0, Number(totalGoats) || 0)`** coerces missing / invalid /
  negative goat counts to `0`, so a zero-goat route quotes `0` with no lorries.
- **`minRequired = hops === 0 ? 1 : 25`** mirrors the order screen: only a hub
  county accepts a single goat.
- **`billsPerLorry = !(hops <= 3)`** is the distance tier switch. Writing it as
  `!(hops <= 3)` (rather than `hops >= 4`) also routes the `Infinity` hops of an
  unknown county onto the far/lorry tier, matching `getNearestHub`.
- **`Math.ceil(qty / 100)`** rounds partial lorry loads up, so `101` goats need
  two lorries while exactly `100` need one. Near routes allocate no lorries even
  for large loads because they bill per goat.
- **`minMet = qty >= minRequired`** keeps the quote separate from the gate: a
  below-minimum route is still quoted (e.g. `300 × 10`) but flagged
  `minMet === false`.

The existing exports (`getNearestHub`, `minGoatsByHops`, `transportCostByHops`)
are not modified.

## Verification

The behavioral harness `tests/transport_hub_routing.test.js` loads the real
module (transpiled from ESM via the babel compiler bundled with `next`) and
asserts on the returned quote and on the existing helpers. It does not inspect
source text and does not depend on the helper name, comments, or formatting.

- At the base commit: the 12 `computeTransportPlan` tests fail (the function is
  absent) and the 3 preservation tests pass.
- After the fix: all 15 tests pass.
