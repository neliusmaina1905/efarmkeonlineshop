// pages/api/pay/mpesa/callback.js
import dbConnect from '../../../../lib/mongodb'
import Order from '../../../../models/Order'
import Product from '../../../../models/Product'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  try {
    const cb = req.body?.Body?.stkCallback
    if (!cb) {
      console.warn('No stkCallback in payload:', req.body)
      return res.status(400).end('Bad Request')
    }

    const { CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = cb

    const meta = (CallbackMetadata?.Item || []).reduce((acc, it) => {
      acc[it.Name] = it.Value
      return acc
    }, {})

    await dbConnect()

    const order = await Order.findOne({ tracking: CheckoutRequestID })
    if (!order) {
      console.warn('Order not found for tracking:', CheckoutRequestID)
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    // If payment failed
    if (ResultCode !== 0) {
      // release reservations if any
      if (Array.isArray(order.cart) && order.cart.length) {
        const ids = order.cart.map(i => i?.id).filter(mongoose.isValidObjectId)
        if (ids.length) {
          await Product.updateMany({ _id: { $in: ids } }, { $set: { reservedUntil: null } })
        }
      }

      order.status = 'failed'
      order.failedReason = ResultDesc || 'STK failed'
      await order.save()
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    // Success path
    const amount = Number(meta.Amount || 0)
    const receipt = meta.MpesaReceiptNumber

    // Idempotency guard: if we already processed this receipt OR already deducted inventory
    if ((order.receipt && order.receipt === receipt) || order.inventoryDeducted === true) {
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    // Apply payment
    order.paid = Number(order.paid || 0) + amount
    const total = Number(order.total || 0)
    order.balance = Math.max(0, total - order.paid)
    order.paidAt = new Date()
    order.receipt = receipt

    // Only mark paid when fully paid (your logic)
    if (order.paid >= total) {
      order.status = 'paid'
    }

    await order.save()

    // If fully paid, decrement inventory atomically (server-side)
    if (order.status === 'paid' && Array.isArray(order.cart) && order.cart.length) {
      for (const item of order.cart) {
        const productId = item?.id
        const qty = Number(item?.quantity || 0)

        if (!mongoose.isValidObjectId(productId) || !Number.isFinite(qty) || qty <= 0) {
          continue
        }

        // Decrement only if enough stock still exists.
        // If this fails, we do NOT silently “sold=true”; we stop.
        const updated = await Product.findOneAndUpdate(
          { _id: productId, quantity: { $gte: qty } },
          [
            { $set: { quantity: { $subtract: ['$quantity', qty] } } },
            { $set: { sold: { $cond: [{ $lte: [{ $subtract: ['$quantity', qty] }, 0] }, true, '$sold'] } } },
            { $set: { reservedUntil: null } },
          ],
          { new: true }
        )

        if (!updated) {
          // This is serious: paid order but stock missing. Flag it.
          order.status = 'needs_review'
          order.failedReason = 'Inventory could not be deducted after payment'
          await order.save()
          return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
        }
      }

      // Mark inventory deducted so retries never double-decrement
      order.inventoryDeducted = true
      await order.save()
    }

    return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
  } catch (err) {
    console.error('Callback handler error:', err)
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
  }
}
