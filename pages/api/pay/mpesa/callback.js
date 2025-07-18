// pages/api/pay/mpesa/callback.js
import dbConnect from '../../../../lib/mongodb'
import Order     from '../../../../models/Order'

export default async function handler(req, res) {
  // 1️⃣ Only accept POST callbacks
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  try {
    // 2️⃣ Dig into the Daraja payload
    const callbackBody = req.body.Body?.stkCallback
    if (!callbackBody) {
      console.warn('No stkCallback in payload:', req.body)
      return res.status(400).end('Bad Request')
    }

    const {
      MerchantRequestID,
      CheckoutRequestID,
      ResultCode,
      ResultDesc,
      CallbackMetadata
    } = callbackBody

    // Pull out any metadata you care about (e.g. Amount, MpesaReceiptNumber, etc.)
    const metadata = (CallbackMetadata?.Item || []).reduce((acc, item) => {
      acc[item.Name] = item.Value
      return acc
    }, {})

    console.log('🌟 M-Pesa STK Callback:', {
      MerchantRequestID,
      CheckoutRequestID,
      ResultCode,
      ResultDesc,
      metadata
    })

    // 3️⃣ Find & update your order in Mongo
    await dbConnect()

    // 🔍 DEBUG: log what we're looking up
    console.log('Looking up order with tracking:', CheckoutRequestID)

    const order = await Order.findOne({ tracking: CheckoutRequestID })

    if (!order) {
      console.warn('Order not found for CheckoutRequestID:', CheckoutRequestID)
    } else {
      if (ResultCode === 0) {
        // Payment succeeded
        order.status     = 'paid'
        order.paidAt     = new Date()
        // Optional: store metadata.MpesaReceiptNumber or metadata.Amount
        order.receipt    = metadata.MpesaReceiptNumber
        order.paidAmount = metadata.Amount
      } else {
        // Payment failed or was cancelled
        order.status       = 'failed'
        order.failedReason = ResultDesc
      }
      await order.save()
      console.log(`Order ${order.tracking} updated to status ${order.status}`)
    }

    // 4️⃣ Always ACK Safaricom with a 200 & result code 0
    return res.status(200).json({
      ResultCode: 0,
      ResultDesc: 'Success'
    })

  } catch (err) {
    console.error('Callback handler error:', err)
    // Still ACK so Daraja doesn’t retry repeatedly
    return res.status(200).json({
      ResultCode: 1,
      ResultDesc: 'Failed'
    })
  }
}
