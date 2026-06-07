# Reference plan

This document explains the intended (reference) solution and why each test exists. It
is the rationale behind `solution/solve.sh`.

## Root cause

A reservation hold is represented only by `Product.reservedUntil` (a timestamp). There
is no field that records *who* owns the hold, and `release` only filters on `_id`.
Therefore release is unauthenticated with respect to the holder: anyone with the
product id can clear the hold.

## Fix overview

Introduce an opaque, server-generated **reservation token** that is:

1. Created on `reserve`.
2. Persisted atomically on the product alongside the hold.
3. Returned to the caller so only they hold it.
4. Required and verified atomically on `release`.

### 1. `models/Product.js`

Add a persisted ownership field next to `reservedUntil`:

```js
reservationToken: {
  type: String,
  default: null,
  index: true,
},
```

This is the durable ownership marker. `default: null` keeps existing documents and the
"not reserved" state consistent.

### 2. `pages/api/products/reserve.js`

- `import crypto from 'crypto'`.
- Generate an unguessable token per successful reserve attempt:
  `const reservationToken = crypto.randomBytes(24).toString('hex')`.
- Store it atomically in the same `findOneAndUpdate` `$set` that writes
  `reservedUntil`. Because the update's filter still contains the
  `$or: [{ reservedUntil: null }, { reservedUntil: { $lte: now } }]` guard, an active
  hold is never matched, so it is never re-tokenized. An expired hold *is* matched, so
  it receives a fresh token (overwriting the stale one).
- Return `reservationToken` in the `200` response body.

All other reserve branches (alias handling, `expiresIn` validation, 403 for catalog,
403 for disabled, 409 for active hold) are untouched.

### 3. `pages/api/products/release.js`

- Read the token from `reservationToken`, falling back to the legacy `token` alias:
  `const rawToken = body.reservationToken ?? body.token`.
- Normalize and reject empties:
  `const reservationToken = typeof rawToken === 'string' ? rawToken.trim() : ''`, and
  return `400` when it is falsy. This covers missing, non-string, and blank/whitespace
  tokens.
- Add `reservationToken` to the `findOneAndUpdate` filter so the hold is cleared only
  when the supplied token matches the persisted one. This is what makes ownership
  atomic: a wrong token simply does not match, so nothing is cleared and the existing
  no-op `200 { released: false }` response is returned.
- On a match, clear **both** fields:
  `{ $set: { reservedUntil: null, reservationToken: null } }`.
- The existing `sold: { $ne: true }` guard remains, so sold products are never cleared.

## Why this is fair and not too easy

The change is small per file but requires correct reasoning across several interacting
concerns. A naive fix that only returns a token, or only requires a token, will fail
several behavioral tests:

- Returning a token but not persisting it → "reserve persists the same token" fails,
  and matching-token release cannot work.
- Requiring a token but not putting it in the atomic filter → wrong-token release would
  still clear the hold (ownership not enforced).
- Forgetting the `token` legacy alias → legacy-alias tests fail.
- Forgetting to trim → blank-token test fails.
- Clearing `reservedUntil` but not the token → "clears the hold and token" fails, and
  the "previous token cannot release the replacement" invariant breaks.
- Re-tokenizing an active hold (e.g., using an unconditional update) → "active hold
  cannot be retokenized" fails.
- Dropping the `sold` guard → "sold product not cleared" preservation test fails.

## Test design (behavioral only)

All tests drive the **real** route handlers (`pages/api/products/reserve` and
`pages/api/products/release`). They mock only:

- `lib/mongodb` — so no real database connection is attempted.
- `models/Product` — replaced with an in-memory store whose `findOneAndUpdate` and
  `findById` honor Mongo-style operators (`$ne`, `$gt`, `$lte`, `$or`, equality). This
  lets the same mock validate both the buggy and fixed handlers purely by behavior.

Ownership is never asserted by inspecting a hard-coded field name or the Mongoose
schema. Persistence is verified by checking that the token value returned by `reserve`
later appears in (and is required by) the stored product, and that a release removes
that value. This keeps the task open to any correct implementation.

### 12 fail-to-pass (fail at base, pass after fix)

1. reserve returns a reservation token to the holder
2. reserve persists the same token with the active hold
3. reserve accepts productId alias while still issuing ownership token
4. release requires a reservation token before clearing a hold
5. release rejects blank reservation tokens without clearing a hold
6. release with the wrong token leaves another buyer hold intact
7. release with the wrong legacy token alias leaves another buyer hold intact
8. release with the matching reservationToken clears the hold and token
9. release with the matching legacy token alias clears the hold and token
10. active unexpired hold cannot be replaced or retokenized by another reserve call
11. a new reservation replaces an expired hold with a fresh token
12. a second expired reservation must not be releasable with the previous token

### 4 pass-to-pass (pass at base and after fix)

1. reserve still rejects catalog products
2. reserve still rejects disabled auction products
3. release remains idempotent for products that are not reserved
4. release does not clear sold products even with a matching token
