Root cause notes:

The invite and registration routes are mostly fine. The invite route creates a deadline, and the registration route already checks for an expired token. The problem is that the invite document never stores that deadline.

`SubadminInvite` only has fields for the email, token, role, and used flag. Mongoose drops anything else. That means `expiresAt` is lost on create, and `usedAt` is also lost when a successful signup marks the invite consumed.

There is a legacy-data wrinkle too. Records that were created before the schema started storing an explicit deadline will still exist without `expiresAt`. Those should not become non-expiring links. The registration check should fall back to the invite creation time and the same one-week window when the explicit deadline is absent.

The registration POST also needs to consume the token safely. The current read-then-save shape can let two submissions observe the same unused invite before either marks it used. The fix should claim the invite in one update before creating the user, so only one request can win.

Reference fix:

Add the two lifecycle dates to the invite schema. Then make the registration expiry check use an effective deadline: the stored `expiresAt` when present, or `createdAt + seven days` for older invite records. For successful POST registration, atomically mark the invite used before creating the account.

Test notes:

The test file uses a fake in-memory collection, but it still creates real `SubadminInvite` documents before saving snapshots. That keeps the strict-schema behavior visible without needing MongoDB. The failing tests cover saved invite deadlines, stale-token rejection through GET and POST, legacy stale tokens that only have `createdAt`, the consumed timestamp after signup, and two simultaneous signup requests for the same token. The passing tests make sure new links, spent links, account creation, and bad invite email handling keep their current behavior.
