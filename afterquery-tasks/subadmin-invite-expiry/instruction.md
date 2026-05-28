The sub-admin onboarding screen has a security hole around invitation age.

Repro I used:

1. An admin sends a sub-admin invite.
2. The recipient ignores the link for more than a week.
3. The recipient opens the old link and can still reach the registration flow.
4. Submitting the form can still create the account.

That should not happen. These invite URLs are meant to be short-lived. Once the stored invite is past its deadline, both parts of the registration flow should treat the token as expired: the page-load check and the final signup request.

Please fix the stored invite data so new invites keep the deadline after they have been saved and loaded again. Also handle older invite records that were created before the deadline was stored. If one of those older records is already more than a week old, do not let it become a permanent invite just because the explicit deadline is missing.

A brand-new invite should still work, and a token that has already been spent should still be rejected as already used.

There is also a double-submit case to close. If the registration form is submitted twice for the same valid token, only one request should be able to consume the invite and create a sub-admin account. The other request should see the token as already used.

One more small audit detail: after a token is successfully used, the invite record should keep the time it was consumed.
