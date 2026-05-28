#!/bin/bash
set -euo pipefail

cd "/app"

cat > /tmp/solution.patch <<'__SOLUTION__'
diff --git a/models/SubadminInvite.js b/models/SubadminInvite.js
--- a/models/SubadminInvite.js
+++ b/models/SubadminInvite.js
@@ -6,6 +6,8 @@ const SubadminInviteSchema = new mongoose.Schema(
     token: { type: String, required: true, unique: true },
     role:  { type: String, default: 'subadmin' },
     used:  { type: Boolean, default: false },
+    expiresAt: { type: Date },
+    usedAt: { type: Date },
   },
   { timestamps: true }
 )
__SOLUTION__

git apply --verbose /tmp/solution.patch
