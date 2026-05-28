An admin can invite someone to become a sub-admin. That link is meant to be temporary; after about a week, the token should no longer open the registration form or create an account.

I found that the cutoff is not surviving a round trip through the database. If an invite is created, the app can later read the token back without any usable expiry on it. That makes an old registration link behave like it is still fresh.

Please make the invite record keep the lifecycle dates it already uses:

- a newly generated invite should remember its expiration time
- an invite older than the allowed window should be rejected when the registration page checks the token
- the same expired token should also be rejected when the signup form is submitted
- an unused invite that is still fresh should keep working
- a token that has already been used should still be blocked as used

Also keep the timestamp for when a successful registration consumes an invite. This is useful audit information and should still be present after the invite is saved.
