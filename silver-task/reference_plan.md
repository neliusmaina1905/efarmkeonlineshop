# Reference Plan

## Root cause

The report is laid out row by row in a single loop that, for each farmer, both draws the row and adds that farmer's gross/county/platform/farmer-net into a running `totals` accumulator. When the current vertical cursor passes the bottom-of-page threshold, the loop opens a fresh page, redraws the column headers, and then **`continue`s to the next iteration** — so the farmer whose row triggered the page break is never drawn and never added to the totals.

Because this happens once per page boundary, exactly one farmer is silently dropped at each page break. The symptom therefore only appears once a roster is large enough to span multiple pages, it scales with roster size (one lost farmer per extra page), and it makes the totals row come out short by precisely the dropped farmers' amounts. Small auctions fit on one page, hit no page break, and look perfectly correct — which is what makes the bug easy to miss.

The cause (a control-flow `continue` in the pagination branch) is far from the visible symptom (missing rows and an under-counted totals line), and there is no in-repo oracle to copy: the sibling JSON endpoint computes its grand totals in a separate pass that has no pagination, so it is correct and gives no hint about the rendering loop.

## Intended fix

When a page break is needed, set up the new page (add page, reset the cursor, redraw the headers) and then **still lay out the current farmer** on the fresh page and include them in the totals, rather than skipping that iteration. After the change, every farmer is drawn exactly once and the running totals include every farmer regardless of how many page breaks occur.

A correct fix keeps everything else intact:

- the report is still built from `auction.farmers`, one row each,
- per-farmer values still come from `computePerGoatSplit` in `lib/revenue.js`, scaled by goat count,
- the totals row still sums gross and farmer net,
- the streaming response, the `Content-Type: application/pdf`, and the `405` / `404` guards are unchanged.

## Test plan

The tests render the endpoint to an in-memory writable and parse the resulting PDF's drawn text. They verify, on a roster large enough to span several pages:

- every captured farmer name appears in the document,
- the totals-row gross equals the sum of gross over all farmers,
- the totals-row farmer net equals the sum of farmer net over all farmers.

And, as guards that must hold before and after the fix:

- a small (single-page) auction lists both farmers with correct totals,
- a single-farmer report renders,
- an empty roster still produces a complete PDF with a totals row,
- the large report is still a complete PDF (PDF signature + EOF marker),
- a non-GET request is rejected with 405,
- a missing auction returns 404.
