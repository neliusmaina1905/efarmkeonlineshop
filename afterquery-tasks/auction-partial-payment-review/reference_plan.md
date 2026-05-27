## Root cause

The callback code already branches on the order type and intends to send partial auction payments to `needs_review`. However, the order type supplied by checkout/admin order creation is not persisted on `Order` documents because the model does not define that field. Mongoose strict mode drops the value, so the callback falls back to `catalog` and marks partial auction payments as `partial`.

## Intended fix

Persist the order source/type on `Order` documents with the existing catalog/auction values so callback processing can distinguish auction orders from catalog orders. The callback behavior itself can remain the same once the order type survives document creation and lookup.

## Test plan

Add focused Jest coverage for the M-Pesa callback:

- a successful partial callback for an auction order should update the order to `needs_review`, set a review reason, update the balance, and avoid inventory deduction
- a successful partial callback for a catalog order should continue to update the order to `partial`

The test uses the actual `Order` model document behavior and mocks database connection, order lookup, and product inventory updates. This exposes the schema/API mismatch at the base commit while keeping the test deterministic and independent of external M-Pesa or MongoDB services.
