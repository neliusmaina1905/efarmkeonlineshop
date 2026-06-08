#!/usr/bin/env bash
set -euo pipefail

# Reference solution for the auction farmer-payout report task.
# Applies a unified diff to the PDF report handler so that, when the table runs
# past the bottom of a page, the farmer whose row triggered the page break is
# laid out on the new page and counted in the totals instead of being skipped.

cd "${REPO_ROOT:-$(git rev-parse --show-toplevel 2>/dev/null || echo .)}"

git apply <<'PATCH'
diff --git a/pages/api/admin/auctions/[id]/farmer-payouts-pdf.js b/pages/api/admin/auctions/[id]/farmer-payouts-pdf.js
--- a/pages/api/admin/auctions/[id]/farmer-payouts-pdf.js
+++ b/pages/api/admin/auctions/[id]/farmer-payouts-pdf.js
@@ -170,13 +170,12 @@ export default async function handler(req, res) {
 
       if (y > PAGE_BOTTOM) {
         // ran out of room: open a fresh page and re-draw the column headers,
-        // then move on to lay out the remaining farmers
+        // then lay out this farmer at the top of the new page
         doc.addPage()
         y = 60
         drawHeaderRow(y)
         y += 16
         doc.fontSize(9).font('Helvetica')
-        continue
       }
 
       doc.text(r.index, col.idx, y)
PATCH

echo "Applied farmer-payout report pagination fix."
