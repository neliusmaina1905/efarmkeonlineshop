#!/usr/bin/env bash
set -euo pipefail

git apply <<'PATCH'
diff --git a/pages/api/admin/auctions/[id]/farmer-payouts-pdf.js b/pages/api/admin/auctions/[id]/farmer-payouts-pdf.js
index 0a709a5..58bcd8d 100644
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
