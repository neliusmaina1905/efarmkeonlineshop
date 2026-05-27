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
index 0dc4762..a5dbe37 100644
--- a/pages/api/pay/mpesa/callback.js
+++ b/pages/api/pay/mpesa/callback.js
@@ -53,23 +53,30 @@ export default async function handler(req, res) {
     const amount = Number(meta.Amount || 0)
     const receipt = meta.MpesaReceiptNumber
 
-    // Idempotency: if we already processed this receipt, do nothing
-    if (receipt && order.receipt && order.receipt === receipt) {
+    const duplicateReceipt = receipt && order.receipt && order.receipt === receipt
+    if (duplicateReceipt && order.inventoryDeducted === true) {
       return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
     }
 
-    // Apply payment
-    order.paid = Number(order.paid || 0) + amount
     const total = Number(order.total || 0)
-    order.balance = Math.max(0, total - order.paid)
-    order.paidAt = new Date()
 
-    if (receipt) order.receipt = receipt
+    // Apply payment only once per receipt. A duplicate callback may still need
+    // to retry inventory if an earlier attempt left the order in review.
+    if (!duplicateReceipt) {
+      order.paid = Number(order.paid || 0) + amount
+      order.paidAt = new Date()
+      if (receipt) order.receipt = receipt
+    } else {
+      order.paid = Number(order.paid || 0)
+    }
+
+    order.balance = Math.max(0, total - order.paid)
 
     // ✅ Deposit rules:
     // - catalog: allow partial (deposit)
     // - auction: requires full payment (otherwise flag for manual review)
-    const src = String(order.source || 'catalog').toLowerCase()
+    const orderSource = String(order.source || 'catalog').toLowerCase()
+    const src = orderSource === 'auction' ? 'auction' : 'catalog'
 
     if (order.paid >= total) {
       order.status = 'paid'
@@ -96,6 +103,7 @@ export default async function handler(req, res) {
     */
     if (order.status === 'paid' && order.inventoryDeducted !== true) {
       let hadInventoryIssue = false
+      const deductedItems = []
 
       for (const item of order.cart || []) {
         const productId = item?.id
@@ -117,6 +125,8 @@ export default async function handler(req, res) {
             continue
           }
 
+          deductedItems.push({ productId, qty })
+
           if (Number(updated.quantity) <= 0) {
             await Product.updateOne({ _id: productId }, { $set: { sold: true } })
           }
@@ -126,13 +136,26 @@ export default async function handler(req, res) {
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
+        order.failedReason = ''
       }
 
       await order.save()
__SOLUTION__

git apply --verbose /tmp/solution.patch
