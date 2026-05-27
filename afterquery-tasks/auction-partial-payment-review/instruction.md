Auction checkout is supposed to be stricter than the normal marketplace checkout. A catalog buyer can pay a deposit through M-Pesa and leave the order in `partial`, but an auction buyer should not get that same treatment. Auction orders need the full amount before they are accepted.

Right now, a successful M-Pesa callback for an auction order can still leave the order looking like an ordinary catalog deposit when the amount paid is below the total.

Please fix the payment callback flow so this case is handled correctly:

- auction order total: `10000`
- amount already paid before the callback: `0`
- successful callback amount: `5000`

After that callback, the order should show `paid` as `5000`, `balance` as `5000`, and `status` as `needs_review`. It should also keep a short reason saying the auction payment needs full payment or manual review. Since the auction order is not fully paid, inventory should not be deducted.

There is one more callback edge case in the same area. When a callback fully pays an order, the code tries to deduct stock. If that stock update fails because the product no longer has enough quantity, or because the inventory update throws, the order should go to manual review. In that situation it should not be marked as if inventory was successfully deducted. Leaving it marked as processed makes the payment hard to recover later because a retry will skip the inventory step.

Do not break the regular catalog deposit behavior. With the same numbers on a catalog order, the order should still become `partial`. Full payments that do deduct stock successfully should still mark inventory as deducted.
