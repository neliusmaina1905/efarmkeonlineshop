This is not a password or session problem. The invite API already computes a deadline and the registration API already knows how to reject a token when that deadline is present. The value disappears between those two places.

The model is the weak link. `SubadminInvite` stores the token and the `used` flag, but it does not declare the date fields that the routes assign. Because Mongoose runs in strict mode, `expiresAt` is stripped when the invite is created. Later, `usedAt` is stripped when the registration flow marks the token consumed.

The reference change is limited to the invite model: declare the expiry date and consumed-at date on the schema. That lets the route code that already exists do its job.

The tests use the real invite model but a tiny fake collection. Documents are persisted with `toObject()` so schema stripping still happens exactly like it does with Mongoose documents. The failing checks prove that the expiry date survives invite creation, that old tokens are refused by both GET and POST registration paths, and that the consumed-at timestamp remains after signup. Passing checks cover fresh links, used links, user creation, and invalid email input.
