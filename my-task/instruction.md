# Transport hub routing: a single source of truth for transport quotes

## Context

EfarmerKE delivers goats from regional hubs. Each Kenyan county sits a number of
**hops** from its nearest hub, and the delivery schedule lives in
`lib/getNearestHub.js`:

- `getNearestHub(countyName)` returns `{ county, hops, minGoats, cost }` for a
  known county, and `{ county: null, hops: Infinity, minGoats: 1, cost: 0 }` for
  an unknown one.
- `minGoatsByHops(hops)` and `transportCostByHops(hops)` describe the per-hop-band
  minimum and a coarse per-band cost.

The admin order screen (`pages/admin/create-order.js`) is where transport is
actually **quoted and billed**. It re-derives the quote inline from
`getNearestHub` plus the goat count, using this pricing model:

\`\`\`js
const PER_GOAT   = 300      // KES per goat
const FLAT_4PLUS = 40000    // KES per lorry
const LORRY_CAP  = 100      // goats per lorry

const hops        = getNearestHub(county).hops
const minRequired = hops === 0 ? 1 : 25
const lorries     = hops >= 4 ? Math.ceil(totalQty / LORRY_CAP) : 0
const transportCost =
  hops <= 3 ? PER_GOAT * totalQty : lorries * FLAT_4PLUS
const minNotMet   = totalQty < minRequired
\`\`\`

Because this logic lives inline in a React page, there is **no single function**
that produces a transport quote, and the coarse `transportCostByHops` helper
(which ignores goat count) does **not** match what customers are actually
charged. Any other caller that needs a quote has to re-implement the rules and
will drift.

## Task

Add a single canonical quote function, **`computeTransportPlan`**, to
`lib/getNearestHub.js`, so the whole app can quote transport from one place using
the pricing model above.

\`\`\`js
import { computeTransportPlan } from '../lib/getNearestHub'

const plan = computeTransportPlan({ county: 'Mandera', totalGoats: 250 })
\`\`\`

`computeTransportPlan({ county, totalGoats })` must return an object with these
fields:

| field           | meaning                                                            |
| --------------- | ------------------------------------------------------------------ |
| `county`        | the resolved hub county name, or `null` for an unknown county      |
| `hops`          | hops to the nearest hub (`Infinity` for an unknown county)         |
| `minRequired`   | minimum goats for the route: `1` at a hub (`hops === 0`), else `25` |
| `lorries`       | lorries allocated (see rules)                                      |
| `transportCost` | total transport cost in KES (see rules)                            |
| `minMet`        | whether `totalGoats` meets `minRequired`                           |

### Pricing rules (derived from the model above)

1. **Goat count** is coerced to a non-negative number (`0` for missing / invalid
   / negative input).
2. **Minimum goats**: a hub county (`hops === 0`) requires `1`; every other
   route requires `25`. `minMet` is `true` when `totalGoats >= minRequired`.
3. **Billing tier by distance**:
   - **Within three hops** (`hops <= 3`, i.e. hubs and near counties): billed
     **per goat** at `300 × totalGoats`, and **no lorries** are allocated
     (`lorries === 0`) regardless of how many goats there are.
   - **Four or more hops** (`hops >= 4`): billed **per lorry**. Each lorry holds
     `100` goats and partial loads round **up**, so
     `lorries = ceil(totalGoats / 100)` and `transportCost = lorries × 40000`.
4. **Unknown county**: `getNearestHub` reports `hops === Infinity`, which is not
   `<= 3`, so an unknown county falls on the **per-lorry (far) tier** with
   `minRequired === 25` and `county === null`.
5. **Zero goats**: cost is `0` and `lorries` is `0` on either tier; `minMet` is
   `false` (zero never meets a minimum, including a hub minimum of `1`).

### Constraints

- Add `computeTransportPlan` as a **named export** of `lib/getNearestHub.js`.
- **Do not change** the existing exports `getNearestHub`, `minGoatsByHops`, or
  `transportCostByHops`, or their behavior.
- Only `lib/getNearestHub.js` needs to change. You do not need to wire the new
  function into the React pages.

## Worked examples

| county     | totalGoats | hops | minRequired | lorries | transportCost | minMet |
| ---------- | ---------- | ---- | ----------- | ------- | ------------- | ------ |
| `Nairobi`  | 10         | 0    | 1           | 0       | 3000          | true   |
| `Baringo`  | 1          | 0    | 1           | 0       | 300           | true   |
| `Machakos` | 30         | 1    | 25          | 0       | 9000          | true   |
| `Machakos` | 10         | 1    | 25          | 0       | 3000          | false  |
| `Meru`     | 50         | 3    | 25          | 0       | 15000         | true   |
| `Mandera`  | 30         | 4    | 25          | 1       | 40000         | true   |
| `Mandera`  | 100        | 4    | 25          | 1       | 40000         | true   |
| `Kisumu`   | 101        | 7    | 25          | 2       | 80000         | true   |
| `Mandera`  | 250        | 4    | 25          | 3       | 120000        | true   |
| `Atlantis` | 30         | ∞    | 25          | 1       | 40000         | true   |
| `Nairobi`  | 0          | 0    | 1           | 0       | 0             | false  |
