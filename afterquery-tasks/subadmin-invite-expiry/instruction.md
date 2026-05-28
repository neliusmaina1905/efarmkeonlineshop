Sub-admin invite links are supposed to expire after a week. The admin endpoint already creates invite URLs with that idea in mind, and the registration endpoint checks for an expired invite before showing the signup form or creating the user.

In practice, old invite links can keep working. A link that was generated more than seven days ago can still validate, and the registration POST can still create a sub-admin account from it.

Please fix the invite flow so the expiry survives saving and loading the invite record. A fresh unused invite should still validate normally. Once the same invite is older than seven days, both the GET validation request and the POST registration request should reject it with the existing expired-invite response. Used invites should still be rejected as used.

When a sub-admin successfully registers, keep recording when the invite was consumed so later audits can see when the token was used.
