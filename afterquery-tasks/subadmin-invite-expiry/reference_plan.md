Root cause notes:

The invite and registration routes are mostly fine. The invite route creates a deadline, and the registration route already checks for an expired token. The problem is that the invite document never stores that deadline.

`SubadminInvite` only has fields for the email, token, role, and used flag. Mongoose drops anything else. That means `expiresAt` is lost on create, and `usedAt` is also lost when a successful signup marks the invite consumed.

Reference fix:

Add the two lifecycle dates to the invite schema. No route rewrite is needed for the main expiry behavior because the route checks are already there.

Test notes:

The test file uses a fake in-memory collection, but it still creates real `SubadminInvite` documents before saving snapshots. That keeps the strict-schema behavior visible without needing MongoDB. The failing tests cover saved invite deadlines, stale-token rejection through GET and POST, and the consumed timestamp after signup. The passing tests make sure new links, spent links, account creation, and bad invite email handling keep their current behavior.
