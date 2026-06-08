# Farmer-payout report is wrong for large auctions

The admin endpoint at `pages/api/admin/auctions/[id]/farmer-payouts-pdf.js` builds an auction's farmer-payout report as a downloadable PDF. It answers a `GET`, looks the auction up, and renders a table with one row per captured farmer (`auction.farmers`) followed by a totals row. Each row shows at least the farmer name, phone, goat count, gross and farmer net; the per-goat amounts come from the revenue split helper in `lib/revenue.js`, scaled by the recorded goat count.

For small auctions the report is correct. The problem shows up once an auction has enough captured farmers that the table no longer fits on a single page:

- Some captured farmers are missing from the report entirely — they never appear as a row.
- The totals row comes out **short**: it no longer equals the sum of every farmer's gross and farmer net.

The bigger the roster, the more farmers go missing, and the further the totals drift from the true sum. The other admin endpoint for the same auction (`farmer-payouts.js`, which returns JSON) reports the full roster and correct grand totals from the same data, so the inputs are fine — it's this report that comes out incomplete.

What a correct report must do, for any number of captured farmers and however many pages the table needs:

- Include **every** captured farmer exactly once.
- End with a totals row whose gross and farmer net equal the sum across **all** captured farmers.
- Still render a complete PDF with the report heading, the auction title, and a totals row when no farmers have been captured yet, and for a single farmer.

Leave the existing guards as they are:

- a non-`GET` method still returns `405` with a method-not-allowed error,
- a missing auction still returns `404` with an auction-not-found error.

Don't change the response field names, the columns, or the revenue math — only the report's content is wrong, not the data or the per-goat split.
