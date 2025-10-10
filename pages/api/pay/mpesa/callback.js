// pages/api/pay/mpesa/callback.js
import dbConnect from '../../../../lib/mongodb'
import Order     from '../../../../models/Order'
import Product   from '../../../../models/Product'

export const config = {
  api: { bodyParser: { sizeLimit: '1mb' } }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  try {
    const stk = req.body?.Body?.stkCallback
    if (!stk) {
      console.warn('❗ Missing stkCallback in payload:', req.body)
      // Still ACK to avoid retries; but signal failure
      return res.status(200).json({ ResultCode: 1, ResultDesc: 'Bad payload' })
    }

    const {
      CheckoutRequestID,
      ResultCode,
      ResultDesc,
      CallbackMetadata
    } = stk

    // Flatten metadata items -> { Amount, MpesaReceiptNumber, PhoneNumber, TransactionDate, ... }
    const meta = Object.fromEntries(
      (CallbackMetadata?.Item || []).map(i => [i.Name, i.Value])
    )

    const amount  = Number(meta.Amount || 0)
    const receipt = meta.MpesaReceiptNumber || ''
    const phone   = String(meta.PhoneNumber || '')
    const paidAt  = meta.TransactionDate
      ? new Date(
          String(meta.TransactionDate).replace(
            /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/,
            '$1-$2-$3T$4:$5:$6'
          )
        )
      : new Date()

    await dbConnect()

    // Find the order created when STK was initiated
    const order = await Order.findOne({ tracking: CheckoutRequestID })
    if (!order) {
      console.warn('⚠️ Order not found for tracking:', CheckoutRequestID)
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'OK (no matching order)' })
    }

    // Keep a small mpesa sub-doc for traceability
    order.mpesa = {
      ...(order.mpesa || {}),
      lastResultCode: Number(ResultCode),
      lastResultDesc: ResultDesc,
      lastReceipt: receipt,
      lastPhone: phone,
      lastAmount: amount,
      lastAt: paidAt
    }

    if (Number(ResultCode) === 0) {
      // Payment success -> add to paid, recompute balance
      const priorPaid  = Number(order.paid || 0)
      const newPaid    = priorPaid + amount
      const total      = Number(order.total || 0)
      const newBalance = Math.max(0, total - newPaid)

      order.paid    = newPaid
      order.balance = newBalance
      order.status  = newBalance === 0 ? 'paid' : 'partial'
      order.paymentMethod = 'mpesa'

      // Append payment record (create the array if missing)
      order.payments = Array.isArray(order.payments) ? order.payments : []
      order.payments.push({
        method: 'mpesa',
        amount,
        receipt,
        phone,
        at: paidAt
      })

      // If fully paid, mark items as sold
      if (newBalance === 0 && Array.isArray(order.cart)) {
        await Promise.all(
          order.cart.map(item =>
            // Some carts store id, some _id—normalize:
            Product.findByIdAndUpdate(item.id || item._id, {
              sold: true,
              reservedUntil: null
            }).catch(() => null)
          )
        )
      }

      await order.save()
    } else {
      // Failed/cancelled payment; do not mark as sold
      order.status = 'failed'
      await order.save()
    }

    // ACK Daraja (must be 200 with ResultCode 0 for success)
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Success' })
  } catch (err) {
    console.error('MPESA CALLBACK ERROR:', err)
    // ACK anyway so Daraja doesn’t retry forever
    return res.status(200).json({ ResultCode: 1, ResultDesc: 'Server error' })
  }
}
