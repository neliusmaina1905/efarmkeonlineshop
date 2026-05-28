#!/bin/bash
set -euo pipefail

cd "/app"

cat > /tmp/solution.patch <<'__SOLUTION__'
diff --git a/models/SubadminInvite.js b/models/SubadminInvite.js
index 195ee4c..8bb8ba3 100644
--- a/models/SubadminInvite.js
+++ b/models/SubadminInvite.js
@@ -7,6 +7,8 @@ const SubadminInviteSchema = new mongoose.Schema(
     token: { type: String, required: true, unique: true },
     role:  { type: String, default: 'subadmin' },
     used:  { type: Boolean, default: false },
+    expiresAt: { type: Date },
+    usedAt: { type: Date },
   },
   { timestamps: true }
 )
diff --git a/pages/api/subadmins/register.js b/pages/api/subadmins/register.js
index 8ccdbe1..faba51c 100644
--- a/pages/api/subadmins/register.js
+++ b/pages/api/subadmins/register.js
@@ -4,6 +4,20 @@ import SubadminInvite from '../../../models/SubadminInvite'
 import User from '../../../models/User'
 import bcrypt from 'bcryptjs'
 
+const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000
+
+function inviteExpired(invite, now = new Date()) {
+  if (!invite) return false
+
+  const explicitExpiry = invite.expiresAt ? new Date(invite.expiresAt) : null
+  const fallbackExpiry = invite.createdAt
+    ? new Date(new Date(invite.createdAt).getTime() + INVITE_TTL_MS)
+    : null
+  const expiresAt = explicitExpiry || fallbackExpiry
+
+  return Boolean(expiresAt && expiresAt < now)
+}
+
 export default async function handler(req, res) {
   await dbConnect()
 
@@ -24,7 +38,7 @@ export default async function handler(req, res) {
       if (invite.used) {
         return res.status(410).json({ error: 'Invite already used' })
       }
-      if (invite.expiresAt && invite.expiresAt < new Date()) {
+      if (inviteExpired(invite)) {
         return res.status(410).json({ error: 'Invite has expired' })
       }
 
@@ -59,7 +73,7 @@ export default async function handler(req, res) {
       if (invite.used) {
         return res.status(410).json({ error: 'Invite already used' })
       }
-      if (invite.expiresAt && invite.expiresAt < new Date()) {
+      if (inviteExpired(invite)) {
         return res.status(410).json({ error: 'Invite has expired' })
       }
 
@@ -71,12 +85,22 @@ export default async function handler(req, res) {
           .json({ error: 'An account with this email already exists' })
       }
 
+      const claimedInvite = await SubadminInvite.findOneAndUpdate(
+        { token, used: { $ne: true } },
+        { $set: { used: true, usedAt: new Date() } },
+        { new: true }
+      )
+
+      if (!claimedInvite) {
+        return res.status(410).json({ error: 'Invite already used' })
+      }
+
       const hash = await bcrypt.hash(password, 10)
 
       // Build a user payload that adapts to your schema
       const payload = {
-        name: name || invite.email.split('@')[0],
-        email: invite.email,
+        name: name || claimedInvite.email.split('@')[0],
+        email: claimedInvite.email,
         role: 'subadmin',
       }
 
@@ -97,10 +121,6 @@ export default async function handler(req, res) {
 
       const user = await User.create(payload)
 
-      invite.used = true
-      invite.usedAt = new Date()
-      await invite.save()
-
       return res.status(201).json({
         ok: true,
         userId: user._id.toString(),
__SOLUTION__

git apply --verbose /tmp/solution.patch
