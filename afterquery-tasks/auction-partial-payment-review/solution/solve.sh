#!/bin/bash
set -euo pipefail

cd "/app"

cat > /tmp/solution.patch <<'__SOLUTION__'
diff --git a/models/Order.js b/models/Order.js
index d35f845..cfb6f75 100644
--- a/models/Order.js
+++ b/models/Order.js
@@ -41,6 +41,13 @@ const OrderSchema = new mongoose.Schema(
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
index 0dc4762..97b1102 100644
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
@@ -96,6 +97,7 @@ export default async function handler(req, res) {
     */
     if (order.status === 'paid' && order.inventoryDeducted !== true) {
       let hadInventoryIssue = false
+      const deductedItems = []
 
       for (const item of order.cart || []) {
         const productId = item?.id
@@ -117,6 +119,8 @@ export default async function handler(req, res) {
             continue
           }
 
+          deductedItems.push({ productId, qty })
+
           if (Number(updated.quantity) <= 0) {
             await Product.updateOne({ _id: productId }, { $set: { sold: true } })
           }
@@ -126,13 +130,25 @@ export default async function handler(req, res) {
         }
       }
 
-      order.inventoryDeducted = true
-
       if (hadInventoryIssue) {
+        for (const deducted of deductedItems) {
+          try {
+            await Product.updateOne(
+              { _id: deducted.productId },
+              { $inc: { quantity: deducted.qty }, $set: { sold: false } }
+            )
+          } catch (rollbackErr) {
+            console.error('Inventory rollback error:', rollbackErr)
+          }
+        }
+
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
