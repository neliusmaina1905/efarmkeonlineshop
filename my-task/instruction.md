# Auction reservation ownership bug

## Context

`efarmerke` is a Next.js marketplace for buying and selling goats. Auction goats can
be placed on a short, timed hold ("reservation") by a buyer while they complete
checkout. Two API routes implement this flow:

- `POST /api/products/reserve` — places a timed hold on an auction product by setting
  `reservedUntil` to a fixed window in the future.
- `POST /api/products/release` — clears an active hold so the product becomes
  reservable again.

## The bug

At the current commit, a reservation has **no concept of ownership**.

- `reserve` creates the hold but never returns anything that identifies the buyer who
  placed it, and it never persists any ownership marker alongside the hold.
- `release` only requires the product `id`. It will clear *any* active hold for that
  product.

This means **any caller who knows an auction product id can release (steal) another
buyer's reservation**, then immediately reserve it themselves. Reservations must be
owned by the buyer who created them.

## Required behavior

Fix the reserve/release flow so that holds are owned by the buyer who created them.

### Reserve (`POST /api/products/reserve`)

1. On a successful reservation, the response **must include an opaque reservation
   token** that identifies the holder.
2. The token **must be persisted on the product** together with the active hold (so a
   later release can verify ownership).
3. The token must be unguessable (generate it with a cryptographically strong random
   source).
4. All existing reserve rules must remain intact:
   - Accept both `id` and the `productId` alias in the request body.
   - Reject a non-numeric `expiresIn` / `expiresInSeconds` with `400`.
   - Reject catalog (non-auction) products with `403`.
   - Reject auction products that are not reserve-enabled with `403`.
   - An **active, unexpired** hold must **not** be replaced or re-tokenized by a new
     reserve call — it must still return `409` ("currently reserved").
   - An **expired** hold must be replaceable: a new reserve call issues a **fresh**
     token and overwrites the stale one.

### Release (`POST /api/products/release`)

1. Release **must require a reservation token**.
   - Accept the token under the field name `reservationToken`.
   - Also accept it under the legacy alias `token` for backward compatibility.
   - A missing or blank/whitespace-only token must be rejected with `400` and must
     **not** clear the hold.
2. A **wrong** token (under either field name) must **not** clear the hold — the other
   buyer's reservation must remain intact.
3. A **matching** token must clear the hold: both the `reservedUntil` window and the
   stored ownership token must be cleared.
4. Existing release semantics must remain intact:
   - Releasing a product that is **not currently reserved** is an idempotent no-op
     that returns `200` with `released: false`.
   - A **sold** product must never be cleared, even when a matching token is supplied.
5. After an expired hold is replaced by a new reservation, the **previous** token must
   **not** be able to release the new hold.

## Scope

You will need to reason across three files that work together:

- `models/Product.js` — persistence of the ownership marker.
- `pages/api/products/reserve.js` — issuing and storing the token atomically.
- `pages/api/products/release.js` — requiring and verifying the token atomically,
  including the backward-compatible alias and the no-op/sold cases.

Do not break any existing behavior. The atomic Mongo conditions matter: ownership must
be enforced inside the `findOneAndUpdate` query so the check and the clear happen
together.
