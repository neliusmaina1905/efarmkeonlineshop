#!/bin/bash
set -euo pipefail
cd "/app"

echo "ORACLE_SOLVE_SH_IS_RUNNING"

cat > /tmp/solution.patch <<'__SOLUTION__'
diff --git a/models/Product.js b/models/Product.js
index 78f35c4..a1e47f7 100644
--- a/models/Product.js
+++ b/models/Product.js
@@ -106,6 +106,12 @@ const ProductSchema = new mongoose.Schema(
       index: true,
     },
 
+    reservationToken: {
+      type: String,
+      default: null,
+      index: true,
+    },
+
     sold: {
       type: Boolean,
       default: false,
diff --git a/pages/api/products/release.js b/pages/api/products/release.js
index fa98769..766d67d 100644
--- a/pages/api/products/release.js
+++ b/pages/api/products/release.js
@@ -11,20 +11,35 @@ export default async function handler(req, res) {
     return res.status(405).end(`Method ${req.method} Not Allowed`)
   }
 
-  const { id } = req.body || {}
+  const body = req.body || {}
+  const { id } = body
 
   if (!id || !mongoose.isValidObjectId(id)) {
     return res.status(400).json({ error: 'Valid product id is required' })
   }
 
+  // ✅ Ownership: caller must present the reservation token they received on reserve.
+  // Accept `reservationToken` and the legacy `token` alias for backward compatibility.
+  const rawToken = body.reservationToken ?? body.token
+  const reservationToken = typeof rawToken === 'string' ? rawToken.trim() : ''
+
+  if (!reservationToken) {
+    return res.status(400).json({ error: 'Valid reservation token is required' })
+  }
+
   await dbConnect()
 
   try {
-    // ✅ Atomic: only clear if currently reserved (reservedUntil not null)
-    // Optional: also ensure not sold
+    // ✅ Atomic: only clear if currently reserved AND the token matches the holder.
+    // Also ensure not sold. Clears both the hold and the stored ownership token.
     const updated = await Product.findOneAndUpdate(
-      { _id: id, reservedUntil: { $ne: null }, sold: { $ne: true } },
-      { $set: { reservedUntil: null } },
+      {
+        _id: id,
+        reservedUntil: { $ne: null },
+        sold: { $ne: true },
+        reservationToken,
+      },
+      { $set: { reservedUntil: null, reservationToken: null } },
       { new: true }
     ).lean()
 
diff --git a/pages/api/products/reserve.js b/pages/api/products/reserve.js
index 512d04e..578150f 100644
--- a/pages/api/products/reserve.js
+++ b/pages/api/products/reserve.js
@@ -2,6 +2,7 @@
 import dbConnect from '../../../lib/mongodb'
 import Product from '../../../models/Product'
 import mongoose from 'mongoose'
+import crypto from 'crypto'
 
 const FIXED_EXPIRES_SEC = 5 * 60 // 🔒 always 5 minutes
 
@@ -31,6 +32,7 @@ export default async function handler(req, res) {
 
   const now = Date.now()
   const reservedUntil = new Date(now + FIXED_EXPIRES_SEC * 1000)
+  const reservationToken = crypto.randomBytes(24).toString('hex')
 
   try {
     /**
@@ -54,6 +56,7 @@ export default async function handler(req, res) {
         $set: {
           reservedUntil,
           reservedAt: new Date(now),
+          reservationToken,
         },
       },
       { new: true }
@@ -90,6 +93,7 @@ export default async function handler(req, res) {
     return res.status(200).json({
       reservedUntil: updated.reservedUntil.toISOString(),
       expiresIn: FIXED_EXPIRES_SEC,
+      reservationToken,
     })
   } catch (err) {
     console.error('Failed to reserve product:', err)
__SOLUTION__

git apply --verbose /tmp/solution.patch

echo "ORACLE_SOLVE_SH_PATCH_APPLIED"

# Sanity greps: confirm the fix landed in all three files (runtime behavior is what the
# tests verify; these are just visible confirmations for the oracle log).
grep -q "reservationToken" models/Product.js \
  && echo "OK: models/Product.js has reservationToken field"
grep -q "crypto.randomBytes" pages/api/products/reserve.js \
  && echo "OK: reserve.js generates a crypto token"
grep -q "reservationToken" pages/api/products/reserve.js \
  && echo "OK: reserve.js stores/returns reservationToken"
grep -q "body.token" pages/api/products/release.js \
  && echo "OK: release.js accepts legacy token alias"
grep -q "reservationToken" pages/api/products/release.js \
  && echo "OK: release.js requires/verifies reservationToken"

echo "ORACLE_SOLVE_SH_DONE"
