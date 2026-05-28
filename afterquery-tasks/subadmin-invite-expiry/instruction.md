The sub-admin onboarding screen has a security hole around invitation age.

Repro I used:

1. An admin sends a sub-admin invite.
2. The recipient ignores the link for more than a week.
3. The recipient opens the old link and can still reach the registration flow.
4. Submitting the form can still create the account.

That should not happen. These invite URLs are meant to be short-lived. Once the stored invite is past its deadline, both parts of the registration flow should treat the token as expired: the page-load check and the final signup request.

Please fix the stored invite data so the existing expiration checks have the information they need after the invite has been saved and loaded again. A brand-new invite should still work, and a token that has already been spent should still be rejected as already used.

One more small audit detail: after a token is successfully used, the invite record should keep the time it was consumed.
