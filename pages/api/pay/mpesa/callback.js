// pages/api/pay/mpesa/callback.js
import dbConnect from '../../../../lib/mongodb'
import Order from '../../../../models/Order'
import Product from '../../../../models/Product'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  // Always ACK quickly; prevent any caching weirdness
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  try {
    const cb = req.body?.Body?.stkCallback

    // Always ACK to prevent Daraja retry storms
    if (!cb) {
      console.warn('No stkCallback in payload:', req.body)
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    const { CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = cb
    const rc = Number(ResultCode)

    const meta = (CallbackMetadata?.Item || []).reduce((acc, it) => {
      if (it?.Name) acc[it.Name] = it.Value
      return acc
    }, {})

    await dbConnect()

    // Your system uses tracking === CheckoutRequestID after initiation
    const order = await Order.findOne({ tracking: CheckoutRequestID })
    if (!order) {
      console.warn('Order not found for tracking:', CheckoutRequestID)
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    /* ---------------- PAYMENT FAILED ---------------- */
    if (rc !== 0) {
      order.status = 'failed'
      order.failedReason = ResultDesc || 'STK failed'
      await order.save()

      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    /* ---------------- PAYMENT SUCCESS ---------------- */
    const amount = Number(meta.Amount || 0)
    const receipt = meta.MpesaReceiptNumber || null

    // Idempotency:
    // If we already stored this receipt, do nothing.
    if (receipt && order.receipt && order.receipt === receipt) {
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    // Apply payment (if amount is present)
    if (Number.isFinite(amount) && amount > 0) {
      order.paid = Number(order.paid || 0) + amount
    }

    const total = Number(order.total || 0)
    order.balance = Math.max(0, total - Number(order.paid || 0))
    order.paidAt = new Date()
    if (receipt) order.receipt = receipt

    // Deposit vs full pay
    if (order.paid >= total) order.status = 'paid'
    else if (order.paid > 0) order.status = 'partial'
    else order.status = 'pending'

    await order.save()

    /* ---------------- INVENTORY DEDUCTION (ONLY WHEN FULLY PAID) ----------------
       No reservation logic anymore. Deduct stock when fully paid.
       Never downgrade payment status if stock deduction fails.
    */
    if (order.status === 'paid' && order.inventoryDeducted !== true) {
      let hadInventoryIssue = false

      for (const item of order.cart || []) {
        const productId = item?.id
        const qty = Number(item?.quantity || 0)

        if (!mongoose.isValidObjectId(productId) || !Number.isFinite(qty) || qty <= 0) {
          hadInventoryIssue = true
          continue
        }

        try {
          const updated = await Product.findOneAndUpdate(
            { _id: productId, sold: { $ne: true }, quantity: { $gte: qty } },
            { $inc: { quantity: -qty } },
            { new: true }
          )

          if (!updated) {
            hadInventoryIssue = true
            continue
          }

          if (Number(updated.quantity) <= 0) {
            await Product.updateOne({ _id: productId }, { $set: { sold: true } })
          }
        } catch (invErr) {
          console.error('Inventory deduction error:', invErr)
          hadInventoryIssue = true
        }
      }

      order.inventoryDeducted = true

      if (hadInventoryIssue) {
        // keep it paid but flag for review
        order.status = 'needs_review'
        order.failedReason =
          order.failedReason || 'Inventory issue after payment (manual review required)'
      }

      await order.save()
    }

    return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
  } catch (err) {
    console.error('Callback handler error:', err)
    // Always ACK so Daraja does not retry forever
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
  }
}
