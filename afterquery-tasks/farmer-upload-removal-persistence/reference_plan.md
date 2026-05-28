Root cause notes:

The review routes already read and write `farmerUploads[].removed`, and they also try to find uploads by `farmerUploads[].uploadId`. The model is missing those fields. `FarmerUploadSchema` only declares `imageUrl`, `phone`, `uploadedAt`, and `approved`, with subdocument `_id` disabled. Under Mongoose strict mode, `removed`, `uploadId`, and manually assigned `_id` values are stripped when the product is saved.

That creates two user-visible issues. A removed upload is changed in memory during the remove request, but after saving and reloading, only `approved: false` remains. The pending-lots route then treats the same upload as a fresh pending item again. Separately, approve/remove actions that depend on an upload id are fragile because the id may not be present on the saved upload entry.

Reference fix:

Make `removed` and `uploadId` real fields on the farmer upload sub-schema. `removed` should default to `false`. Existing route logic can then persist soft deletion, preserve ids for admin actions, and keep the current approved/pending filters working.

Test notes:

The tests use the real `Product` model with mocked `Product.findById`, `Product.find`, and auction lookup. Product saves go through `toObject()` into an in-memory store, so strict-schema field stripping is visible without MongoDB. The fail-to-pass tests cover schema paths, removed-state persistence, pending list filtering after reload, preserving upload ids from approve, and removing by saved upload id. The pass-to-pass tests cover genuine pending uploads, approved upload listings, shared-image cleanup, and existing validation for missing upload ids.
