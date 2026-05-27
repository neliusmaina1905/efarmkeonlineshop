Auction checkout is supposed to be stricter than the normal marketplace checkout. A catalog buyer can pay a deposit through M-Pesa and leave the order in `partial`, but an auction buyer should not get that same treatment. Auction orders need the full amount before they are accepted.

Right now, a successful M-Pesa callback for an auction order can still leave the order looking like an ordinary catalog deposit when the amount paid is below the total.

Please fix the payment callback flow so this case is handled correctly:

- auction order total: `10000`
- amount already paid before the callback: `0`
- successful callback amount: `5000`

After that callback, the order should show `paid` as `5000`, `balance` as `5000`, and `status` as `needs_review`. It should also keep a short reason saying the auction payment needs full payment or manual review. Since the auction order is not fully paid, inventory should not be deducted.

There is one more callback edge case in the same area. When a callback fully pays an order, the code tries to deduct stock from every cart item. If one item is deducted and a later item cannot be deducted because stock is too low, or because the inventory update throws, the order should go to manual review. In that situation it should not be marked as if inventory was successfully deducted.

Also make the retry safe. A failed full-payment inventory pass should not leave some earlier cart items permanently deducted while later ones failed. If the callback cannot finish the whole cart, any stock it already took for that same callback should be put back before the order is left for manual review. Leaving a half-deducted cart behind makes the next callback/retry over-count the inventory change.

There is also a retry case that matters after staff correct stock manually. If Safaricom sends the same successful receipt again for an order that is already paid but still in manual review because inventory failed earlier, the callback should retry the stock step without adding the payment a second time. Once inventory succeeds, the order can leave review as paid. If inventory was already deducted for that receipt, the duplicate callback should remain a no-op.

Do not break the regular catalog deposit behavior. With the same numbers on a catalog order, the order should still become `partial`. Full payments that do deduct stock successfully should still mark inventory as deducted.
