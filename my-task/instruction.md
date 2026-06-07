# Reservation holds can be hijacked on the auction floor

## What we're seeing

EfarmerKE lets a buyer put a short, timed hold on an auction goat while they finish
checkout, and lets them drop that hold early if they change their mind. Support is
fielding a steady stream of complaints that holds are vanishing out from under people: a
buyer reserves a goat, and moments later — long before the hold's clock runs out — the
goat is free again and someone else has snapped it up. Nobody on the original buyer's
side cancelled anything.

## Where it comes from

Walk the two handlers that drive this, `POST /api/products/reserve` and
`POST /api/products/release`, and the cause is plain: a hold is anonymous. Reserving
stamps the product with an expiry and nothing else, so the record of a hold knows when
it ends but never who owns it. Releasing, in turn, keys off the product id and nothing
more — present an id that has an active hold and the handler dutifully clears it, no
questions asked. That is the whole vulnerability: a hold is a piece of shared state that
any request can tear down, so whoever learns a product's id can evict the rightful
holder and take their place.

## What "fixed" means

The fix is to give a hold an owner and to refuse to tear one down for anybody else.
Picture the handler minting a bearer credential when a hold is created and checking that
credential before it will ever undo one; everything below follows from that idea, but it
is on you to work out the mechanics that make each case come out right.

When a reserve succeeds, the caller must walk away holding something only they could
have: an opaque, unpredictable credential, handed back on the response as
`reservationToken`. That same credential has to be recorded against the hold itself — a
credential the server forgets the instant it issues is proof of nothing — so that a later
release can be measured against it. (Reserve's existing contract for *which* product to
act on does not change: callers may still name the product with either `id` or
`productId`.)

Release becomes the gatekeeper. It now has to be handed a credential and has to weigh it
against the one the hold remembers before it disturbs any state. A request bearing the
wrong credential must come away having accomplished nothing, the hold left precisely as
it was found, because anything less reopens the very hole we are closing. A request
bearing the right credential — and only such a request — may drop the hold; and when it
does, it must retire the hold *and* the credential together, leaving nothing behind that
a replayed credential could later match. A request bearing no real credential at all is
just a bad request: treat a missing value, and equally a blank or whitespace-only one,
the way this handler already treats a missing or malformed product id, and answer it the
same way rather than dressing it up as an authorization failure.

One wrinkle from the field: not every client has been updated in lockstep. The freshly
minted credential rides home under the name `reservationToken`, but a meaningful slice of
older traffic still presents the same value to release under an earlier name, `token`.
Those callers cannot be left out in the cold — release has to recognize the credential
whichever of the two names it arrives under.

## What must still hold true

Tightening release must not loosen anything else, and the existing guard rails around
reserving have to survive untouched. Reserving stays the privilege of genuine auction
stock: a catalog goat, or an auction goat that has not been switched on for reservations,
must be turned away just as it is today. A hold that is still alive is exclusive — while a
buyer's unexpired hold stands, a second reserve attempt cannot quietly seize it or mint a
fresh credential over the top of it; the standing hold and its owner win, and that second
caller walks away empty-handed. Only once a hold's window has actually elapsed does the
goat come back into play, and a reservation taken after that point is a clean slate: it
earns its own new credential, and nothing about the dead hold — its old credential least
of all — may bleed through into the new one.

Release, finally, has to stay calm when there is nothing for it to do. Asked to drop a
hold on a goat that has already been sold, it must refuse to disturb it. Asked to drop a
hold on a goat that is not actually carrying a live reservation, it must shrug and report
that there was nothing to release rather than erroring out. These idempotent, do-no-harm
paths are part of the contract and must keep behaving exactly as they do now.

## A word on doing it properly

Because this is a security fix, the relationship between the check and the change is part
of the work: a correct solution closes the gap completely, leaving no instant in which a
hold looks owned by one caller while it is actually being claimed or cleared by another.
The surface you need to touch is small — the product model and the two route handlers
named above — and the existing reserve/release code, including the way it already shapes
its error responses, is the pattern to follow.
