# Reference plan

## Root cause

`pages/api/admin/auctions/[id]/farmer-payouts.js` builds the payout summary by
querying the **sale-side `Product` collection**:

```js
const products = await Product.find({
  auction: id,
  source: 'auction',
  sold: true,
  archived: { $ne: true },
  'farmer.phone': { $exists: true, $ne: '' },
}).select('price quantity farmer').lean()
```

It then groups those product rows by normalized phone (`byFarmer` map) and emits
one summary row per phone. This is the source of the drift:

- Membership comes from sale records, not from the prepared ledger.
- Quantity and price come from sale records (mutable, late, duplicated, edited).
- Grouping by phone collapses distinct prepared entries that share a phone.
- A farmer with no sold products produces no row; a sale record with no prepared
  entry produces a spurious row.

The prepared payout ledger already lives on the auction document as
`auction.farmers` (see `models/Auction.js`, `FarmerSubSchema`: `name`, `phone`,
`constituency`, `ward`, `goatsSupplied`, `pricePerGoat`, …).

## Fix

Rebuild the summary from `auction.farmers` instead of from `Product`:

1. **Stop querying `Product`.** Remove the sale-side query entirely; the report
   must not read the mutable sale source for row membership or values.
2. **Iterate the prepared entries in order**, emitting exactly one row per entry
   (`Array.prototype.map`), so distinct entries stay distinct rows regardless of
   overlapping name / phone / constituency / ward.
3. **Resolve the recorded quantity** from the first present field among
   `goatsSupplied`, `goatCount`, `count`, `quantity`. "Present" means
   `!== undefined && !== null`, so an explicit `0` is honored and does not fall
   through to a later alias.
4. **Resolve the recorded per-goat value** from the first present field among
   `pricePerGoat`, `payoutPerGoat`, `amountPerGoat`, `unitPrice`, with the same
   explicit-`0` rule.
5. **Reuse `computeLotSplit({ price, quantity }, auction)`** from
   `lib/revenue.js` so the percent/flat split, the no-config default split, and
   the non-negative farmer-net clamp are all preserved unchanged.
6. **Accumulate `grandTotals`** across the emitted rows and round monetary
   fields, keeping the existing `200` response shape (`auctionId`,
   `auctionTitle`, `revenueConfig`, `summary`, `grandTotals`).
7. **Leave the guards untouched**: method check (`405`), id validation (`400`)
   before any DB access, authorization (`401`), and missing auction (`404`).

A small helper reads the first present numeric alias:

```js
function readNumberField(entry, fields) {
  for (const field of fields) {
    const value = entry[field]
    if (value !== undefined && value !== null) {
      return Number(value) || 0
    }
  }
  return 0
}
```

(The exact helper name is irrelevant — only the behavior matters.)

## Why this satisfies the edge cases

- **Empty ledger / sold products present** → no rows (membership is the ledger).
- **Ledger present / no sold products** → rows still produced.
- **Conflicting sale records** → ignored for membership, quantity, and value.
- **Repeated entries sharing a phone** → kept as separate rows (no grouping).
- **Legacy aliases** → honored via the ordered field lists.
- **Explicit `0`** → honored, not skipped.
- **Zero-valued entries** → still emitted as rows.
- **Revenue split / default split / clamp** → unchanged via `computeLotSplit`.

## Verification

The behavioral harness `tests/auction_farmer_payout_source.test.js` loads the
real handler (transpiled from ESM via the babel compiler that ships with
`next`), mocks the data layer (`lib/mongodb`, `models/Auction`, `models/Product`,
`lib/revenue`, auth), and asserts on the JSON response and on whether the
sale-side `Product` source was queried. It does not inspect source text and does
not depend on helper names, comments, or formatting.

- At the base commit: the 12 ledger-source tests fail and the 3 guard/empty
  tests pass.
- After the fix: all 15 tests pass.
