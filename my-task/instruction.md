# Bug report: auction buyers are losing reservations they paid attention to

## Summary

On the auction side of the marketplace a buyer can place a short, timed hold on a
goat while they finish checkout, and can cancel that hold to put the goat back up for
grabs. We are getting complaints that buyers lose holds they never released: a goat a
buyer has reserved suddenly goes free and is taken by somebody else, well before the
first buyer's window runs out.

## Endpoints involved

- `POST /api/products/reserve` — places the hold.
- `POST /api/products/release` — cancels a hold.

## What is going wrong

Today the two endpoints treat a hold as anonymous. Reserve records *that* a hold
exists and *when* it expires, but nothing ties the hold to the buyer who created it.
Release then acts on a product by its id alone. So anyone who can discover an auction
product's id can cancel a hold they did not place — and immediately grab the goat for
themselves. Holds have to belong to the buyer who created them, and only that buyer may
cancel one.

## Required behavior after the fix

Reservations must be owned. Stated purely in terms of what an API client can observe:

- A successful reserve must hand the caller back proof of ownership: an opaque,
  unpredictable `reservationToken` in the response body. The hold the server keeps must
  remember that proof so it can be checked when the hold is later cancelled.
- Release must demand that proof before it will cancel anything. It reads the proof from
  the request body under **two accepted field names**, and must support **both**:
  - `reservationToken` — the current field name, and
  - `token` — a legacy field name that older clients still send.

  These two field names are interchangeable: a request may carry the proof under either
  one, and the endpoint must treat them identically. In particular, a *matching* value
  supplied under the legacy `token` field must cancel the hold exactly as the same
  matching value supplied under `reservationToken` would, and a *wrong* value under
  either field must be rejected. (If a request somehow includes both, prefer
  `reservationToken`.)

  A release that arrives without a genuinely usable proof under either field name must be
  refused and must leave the hold untouched. Treat an absent value, and an empty or
  whitespace-only value, the same way: there is no proof, so reject it the way this
  handler already rejects a missing/invalid product id — with a `400` — rather than with
  an auth-style status.
- Proof that does not match the hold's owner must be rejected, and must leave the hold
  exactly as it was. This is the entire point of the change: a stranger's request can
  never free another buyer's goat.
- Only a caller presenting the matching proof may cancel the hold. When they do, clear
  the hold itself *and* wipe the stored ownership proof along with it, so that the exact
  proof just used (or any older one) can never be replayed to cancel a future hold.

## Behavior that must not regress

The reservation flow already enforces rules that customers rely on. The fix must keep
every one of them working exactly as before:

- Reserve still accepts the product under either `id` or `productId`.
- Reserve still turns away non-auction (catalog) goats, and auction goats that are not
  reserve-enabled.
- A live hold is exclusive. While a buyer's unexpired hold stands, a second reserve
  attempt must neither take it over nor mint a competing proof for it. Once a hold's
  window has lapsed, however, the goat is available again and a brand-new reservation
  stands entirely on its own — proof from the lapsed hold must never carry over to it.
- Release stays safe and idempotent whenever there is nothing legitimate to cancel: an
  already-sold goat is never freed, and asking to release a goat that is not currently
  holding a live reservation simply reports that nothing happened.

## Notes

This is a security fix, so be deliberate about the relationship between the ownership
check and the state change — a correct solution must not leave a gap in which the check
appears to pass while the hold is actually claimed or cleared by someone else. The
behavior you need to change lives in the product model and in the two API route
handlers above; the existing reserve/release logic and its error responses are your
guide for the conventions to follow.
