#!/bin/bash
set -euo pipefail

cd "/app"

cat > /tmp/solution.patch <<'__SOLUTION__'
diff --git a/models/Product.js b/models/Product.js
index 78f35c4..8a7c918 100644
--- a/models/Product.js
+++ b/models/Product.js
@@ -5,8 +5,10 @@ const FarmerUploadSchema = new mongoose.Schema(
   {
     imageUrl:   { type: String, required: true, trim: true },
     phone:      { type: String, trim: true },
+    uploadId:   { type: String, trim: true },
     uploadedAt: { type: Date, default: Date.now },
     approved:   { type: Boolean, default: false },
+    removed:    { type: Boolean, default: false },
   },
   { _id: false }
 )
__SOLUTION__

git apply --verbose /tmp/solution.patch
