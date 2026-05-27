#!/bin/bash
set -euo pipefail

cd "/app/efarmerke"

cat > /tmp/solution.patch <<'__SOLUTION__'
diff --git a/models/Order.js b/models/Order.js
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
 
__SOLUTION__

git apply --verbose /tmp/solution.patch
