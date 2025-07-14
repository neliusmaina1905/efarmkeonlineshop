// pages/api/pay/mpesa/callback.js

import dbConnect from '../../../../lib/mongodb'
import Order from '../../../../models/Order'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  try {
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

    // extract metadata items (Amount, MpesaReceiptNumber, etc.)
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

    // connect to DB and update order
    await dbConnect()
    const order = await Order.findOne({ tracking: CheckoutRequestID })

    if (order) {
      if (ResultCode === 0) {
        order.status = 'paid'
        order.paidAt = new Date()
        // you could also save metadata.receiptNumber, metadata.Amount, etc.
        await order.save()
        console.log(`Order ${order.tracking} marked as paid`)
      } else {
        console.warn(`Payment failed for ${order.tracking}:`, ResultDesc)
      }
    } else {
      console.warn('Order not found for CheckoutRequestID:', CheckoutRequestID)
    }

    // Acknowledge to Safaricom
    return res.status(200).json({
      ResultCode: 0,
      ResultDesc: 'Success'
    })
  } catch (err) {
    console.error('Callback handler error:', err)
    // still ACK so Daraja won’t retry
    return res.status(200).json({
      ResultCode: 1,
      ResultDesc: 'Failed'
    })
  }
}
