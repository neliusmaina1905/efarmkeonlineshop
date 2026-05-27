## Problem

M-Pesa callbacks currently classify partial payments correctly for catalog orders, but auction orders must follow a stricter rule: an auction order is only valid after the full amount is paid.

When a successful M-Pesa callback is received for an auction order and the paid amount is less than the order total, the order should be sent to manual review instead of being treated as a normal catalog deposit.

## Expected behavior

For an auction order with a total of `10000`, an existing paid amount of `0`, and a successful callback amount of `5000`:

- the order balance should become `5000`
- the order status should become `needs_review`
- the order should include a failure/review reason explaining that auction orders require full payment or manual review
- inventory should not be deducted

Catalog orders should continue to allow partial M-Pesa deposits. For the same amounts on a catalog order, the status should still become `partial`.

The relevant flow is the order data used by checkout/admin order creation and the successful callback handling in `pages/api/pay/mpesa/callback.js`.
