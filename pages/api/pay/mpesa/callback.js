// pages/api/pay/mpesa/callback.js
import dbConnect from '../../../../lib/mongodb'
import Order     from '../../../../models/Order'
import Product   from '../../../../models/Product'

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

    // Flatten metadata -> { Amount, MpesaReceiptNumber, PhoneNumber, ... }
    const meta = (CallbackMetadata?.Item || []).reduce((acc, it) => {
      acc[it.Name] = it.Value
      return acc
    }, {})

    await dbConnect()

    // Find order by tracking (we saved CheckoutRequestID as `tracking`)
    let order = await Order.findOne({ tracking: CheckoutRequestID })
    if (!order) {
      console.warn('Order not found for tracking:', CheckoutRequestID)
      // ACK anyway so Daraja doesn’t retry forever
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    if (ResultCode !== 0) {
      // Payment failed
      order.status = 'failed'
      order.failedReason = ResultDesc || 'STK failed'
      await order.save()
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    // ---- Success path ----
    const amount = Number(meta.Amount || 0)
    const receipt = meta.MpesaReceiptNumber

    // Idempotency: if receipt already applied, do nothing
    // (Optional: keep a receipts array on the order; here we use a simple guard)
    if (order.receipt && order.receipt === receipt) {
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
    }

    // Add payment and recompute balance
    order.paid = Number(order.paid || 0) + amount
    const total = Number(order.total || 0)
    order.balance = Math.max(0, total - order.paid)

    // Mark timestamps / receipt
    order.paidAt = new Date()
    order.receipt = receipt

    // If fully paid (or overpaid), set status=paid
    if (order.paid >= total) {
      order.status = 'paid'
    }

    await order.save()

    // If fully paid, mark products as sold and release holds
    if (order.status === 'paid' && Array.isArray(order.cart) && order.cart.length) {
      await Promise.all(
        order.cart.map((item) =>
          Product.findByIdAndUpdate(item.id, {
            sold: true,
            reservedUntil: null,
          })
        )
      )
    }

    // Always ACK Safaricom with HTTP 200
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
  } catch (err) {
    console.error('Callback handler error:', err)
    // Still ACK; Daraja treats 200 as received and won’t spam retries
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK' })
  }
}
