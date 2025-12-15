// pages/api/pay/mpesa/callback.js
import dbConnect from '../../../../lib/mongodb'
import Order from '../../../../models/Order'
import Product from '../../../../models/Product'
import mongoose from 'mongoose'

// (optional) make sure Next parses JSON; keep default true.
// export const config = { api: { bodyParser: true } }

function safeParseBody(body) {
  // Next usually gives an object, but sometimes it’s a string.
  if (!body) return null
  if (typeof body === 'object') return body
  if (typeof body === 'string') {
    try {
      return JSON.parse(body)
    } catch (e) {
      return null
    }
  }
  return null
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  try {
    const parsed = safeParseBody(req.body)

    // 🔥 TEMP DEBUG: log the shape (remove later)
    console.log('MPESA CALLBACK content-type:', req.headers['content-type'])
    console.log('MPESA CALLBACK parsed?', Boolean(parsed))
    if (!parsed) console.log('MPESA CALLBACK raw body:', String(req.body).slice(0, 400))

    const cb = parsed?.Body?.stkCallback
    if (!cb) {
      console.warn('No stkCallback in payload (ACKing).')
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    const { CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = cb
    const rc = Number(ResultCode)

    const meta = (CallbackMetadata?.Item || []).reduce((acc, it) => {
      if (it?.Name) acc[it.Name] = it.Value
      return acc
    }, {})

    console.log('MPESA CALLBACK CheckoutRequestID:', CheckoutRequestID)
    console.log('MPESA CALLBACK ResultCode:', rc, 'ResultDesc:', ResultDesc)
    console.log('MPESA CALLBACK meta keys:', Object.keys(meta))

    await dbConnect()

    const order = await Order.findOne({ tracking: CheckoutRequestID })
    if (!order) {
      console.warn('Order not found for tracking:', CheckoutRequestID)
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    // ---------- PAYMENT FAILED ----------
    if (!Number.isFinite(rc) || rc !== 0) {
      order.status = 'failed'
      order.failedReason = ResultDesc || 'STK failed'
      await order.save()
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    // ---------- PAYMENT SUCCESS ----------
    const amount = Number(meta.Amount || 0)
    const receipt = meta.MpesaReceiptNumber

    // idempotency
    if (receipt && order.receipt && order.receipt === receipt) {
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    order.paid = Number(order.paid || 0) + amount
    const total = Number(order.total || 0)
    order.balance = Math.max(0, total - order.paid)
    order.paidAt = new Date()
    if (receipt) order.receipt = receipt

    // deposit vs full
    if (order.paid >= total) order.status = 'paid'
    else if (order.paid > 0) order.status = 'partial'
    else order.status = 'pending'

    await order.save()

    // inventory deduction ONLY when fully paid
    if (order.status === 'paid' && order.inventoryDeducted !== true) {
      let hadInventoryIssue = false

      for (const item of order.cart || []) {
        const productId = item?.id
        const qty = Number(item?.quantity || 0)

        if (!mongoose.isValidObjectId(productId) || !Number.isFinite(qty) || qty <= 0) {
          continue
        }

        try {
          const updated = await Product.findOneAndUpdate(
            { _id: productId, quantity: { $gte: qty } },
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
        } catch (e) {
          hadInventoryIssue = true
          console.error('Inventory deduction error:', e)
        }
      }

      order.inventoryDeducted = true
      if (hadInventoryIssue) {
        order.status = 'needs_review'
        order.failedReason =
          order.failedReason || 'Inventory issue after payment (manual review required)'
      }
      await order.save()
    }

    return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
  } catch (err) {
    console.error('Callback handler error:', err)
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
  }
}
