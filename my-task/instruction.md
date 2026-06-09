# Auction payout ledger drift

## Context

EfarmerKE runs livestock auctions. When an auction is **prepared**, the admin
captures a payout ledger on the auction document: one entry per farmer who
supplied goats, recording the farmer's identity, how many goats they supplied,
and the agreed per-goat payout value. This captured ledger is the record of what
each farmer is owed.

Separately, as the auction runs, individual goat **lots are sold**. Those sales
are stored as `Product` records (`source: 'auction'`, `sold: true`, …). Sale
records are *operational*: they can be created late, duplicated, archived,
edited, or never written at all, and they can carry farmer identity that no
longer matches the prepared ledger.

The admin **farmer payout report** is served by:

```
pages/api/admin/auctions/[id]/farmer-payouts.js
```

It returns a JSON summary describing what each farmer should be paid.

## The bug

At the base commit, the report reconstructs the farmer payout rows from the
**mutable sale-side `Product` records** rather than from the **prepared payout
ledger** captured on the auction. As a result the report drifts away from what
was actually prepared:

- Rows can disappear when a farmer's lots were never written as sold products.
- Rows can be invented from sale records that were not part of preparation.
- Goat quantities can be wrong when sale records were duplicated, partial, or
  edited after preparation.
- Per-goat payout values can be wrong when sale prices were edited after
  preparation.
- Separate prepared entries that happen to share a phone number get collapsed
  into a single row.

## Required behavior

Fix the endpoint so that the payout report **describes the prepared payout
ledger captured on the auction**:

1. **Prepared payout entries decide row membership.** The set of payout rows is
   exactly the set of prepared entries captured on the auction.
2. **Sale records never decide membership.** Later operational sale records must
   not add, remove, or replace payout rows.
3. **Sale records never override recorded quantity.** The goat quantity in a row
   comes from the prepared entry, not from sale records.
4. **Sale records never override recorded per-goat value.** The per-goat payout
   value comes from the prepared entry, not from sale records.
5. **Separate prepared entries stay separate rows**, even when their name,
   phone, constituency, or ward overlap. Do not group or de-duplicate entries.
6. **Zero-valued prepared entries are still returned.** A prepared entry whose
   quantity is `0` or whose per-goat value is `0` must still appear as a row.

### Legacy field aliases

Prepared entries may come from older preparation flows and use different field
names. Read the **recorded quantity** from the first of these fields that is
present, in this order:

```
goatsSupplied, goatCount, count, quantity
```

Read the **recorded per-goat value** from the first of these fields that is
present, in this order:

```
pricePerGoat, payoutPerGoat, amountPerGoat, unitPrice
```

The field order matters. **If an earlier supported field is present with the
value `0`, that `0` is the recorded value** — do not treat a present `0` as
"missing" and fall through to a later field.

### Revenue split (must be preserved)

Per-goat gross is split into county, platform, and farmer-net portions using the
existing revenue logic in `lib/revenue.js`:

- County and platform portions may be `percent` or `flat`.
- When the auction has **no saved revenue settings**, the existing default split
  behavior still applies.
- **Farmer net is never negative**: when configured fees exceed the gross value,
  the farmer-net portion is clamped to `0`.

Each row reports `totalGoats` and the per-row `gross`, `county`, `platform`, and
`farmerNet` (recorded value applied across the recorded quantity). The response
also reports `grandTotals` across all rows.

### Response shape (must be preserved)

A successful (`200`) response keeps the same shape:

```json
{
  "auctionId": "…",
  "auctionTitle": "…",
  "revenueConfig": { … } ,
  "summary": [
    {
      "farmerName": "…",
      "phone": "…",
      "constituency": "…",
      "ward": "…",
      "totalGoats": 0,
      "gross": 0,
      "county": 0,
      "platform": 0,
      "farmerNet": 0
    }
  ],
  "grandTotals": {
    "goats": 0,
    "gross": 0,
    "county": 0,
    "platform": 0,
    "farmerNet": 0
  }
}
```

Monetary fields are rounded integers.

### Guard behavior (must be preserved)

The existing guards must keep working unchanged:

- Non-`GET` methods are rejected with `405`.
- Invalid auction ids are rejected with `400` **before** any database work.
- Unauthorized requests (role other than `admin` / `subadmin`) are rejected with
  `401`.
- A missing auction returns `404`.

## Scope

You only need to change the endpoint file:

```
pages/api/admin/auctions/[id]/farmer-payouts.js
```

Do not change `lib/revenue.js`, the models, or the response contract.
