#!/bin/bash
set -euo pipefail

cd "/app"

cat > /tmp/solution.patch <<'__SOLUTION__'
diff --git a/models/Order.js b/models/Order.js
--- a/models/Order.js
+++ b/models/Order.js
@@ -41,5 +41,12 @@ const OrderSchema = new mongoose.Schema(
     // ✅ IMPORTANT: do NOT store null before STK (missing field avoids unique conflicts)
     tracking: { type: String, default: undefined },
 
+    source: {
+      type: String,
+      enum: ['catalog', 'auction'],
+      default: 'catalog',
+      index: true,
+    },
+
     customerName: { type: String, required: true },
     phone:        { type: String, required: true },
diff --git a/pages/api/pay/mpesa/callback.js b/pages/api/pay/mpesa/callback.js
--- a/pages/api/pay/mpesa/callback.js
+++ b/pages/api/pay/mpesa/callback.js
@@ -69,7 +69,8 @@ export default async function handler(req, res) {
     // ✅ Deposit rules:
     // - catalog: allow partial (deposit)
     // - auction: requires full payment (otherwise flag for manual review)
-    const src = String(order.source || 'catalog').toLowerCase()
+    const orderSource = String(order.source || 'catalog').toLowerCase()
+    const src = orderSource === 'auction' ? 'auction' : 'catalog'
 
     if (order.paid >= total) {
       order.status = 'paid'
@@ -126,13 +127,14 @@ export default async function handler(req, res) {
         }
       }
 
-      order.inventoryDeducted = true
-
       if (hadInventoryIssue) {
         // ✅ Fix: use schema status, not needsReview boolean
         order.status = 'needs_review'
         order.failedReason =
           order.failedReason || 'Inventory issue after payment (manual review required)'
+        order.inventoryDeducted = false
+      } else {
+        order.inventoryDeducted = true
       }
 
       await order.save()
__SOLUTION__

git apply --verbose /tmp/solution.patch
