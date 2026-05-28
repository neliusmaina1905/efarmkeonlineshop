Admins review farmer-submitted auction photos before those photos become visible on an auction lot.

The review flow has two related persistence problems. First, removing a farmer upload only works until the product is saved and loaded again. A removed photo can come back in the pending review queue after a refresh because the soft-delete state is not kept on the upload record.

Second, some farmer upload entries do not keep a stable upload identifier after saving. That makes the admin approve/remove endpoints unreliable: the UI may send an upload id that was shown in a previous list response, but the saved product no longer has that identifier on the upload entry.

Please fix the farmer upload data so the review state survives a save/reload cycle:

- removed uploads should stay out of the pending queue
- removed uploads should stay out of the approved-photo list
- approving an upload should keep a stable `uploadId` when that is what the admin action used
- removing by a previously saved `uploadId` should work without requiring the image URL as a fallback
- normal pending uploads and normal approved uploads should still appear in the right lists
- removing one upload should not delete the product image if another active approved upload still uses the same URL

Keep this scoped to the farmer upload review lifecycle. Do not change checkout, cart, payment, or auction bidding behavior.
