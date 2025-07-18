// pages/api/pay/mpesa/callback.js
import dbConnect from '../../../../lib/mongodb'
import Order     from '../../../../models/Order'
import Product   from '../../../../models/Product'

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
      CheckoutRequestID,
      ResultCode,
      ResultDesc,
      CallbackMetadata
    } = callbackBody

    // Pull out any metadata
    const metadata = (CallbackMetadata?.Item || []).reduce((acc, item) => {
      acc[item.Name] = item.Value
      return acc
    }, {})

    console.log('🌟 M-Pesa STK Callback:', {
      CheckoutRequestID,
      ResultCode,
      ResultDesc,
      metadata
    })

    // 3️⃣ Connect and update order
    await dbConnect()
    console.log('Looking up order with tracking:', CheckoutRequestID)

    // Determine fields to update
    const updateFields = ResultCode === 0
      ? {
          status:     'paid',
          paidAt:     new Date(),
          receipt:    metadata.MpesaReceiptNumber,
          paidAmount: metadata.Amount
        }
      : {
          status:       'failed',
          failedReason: ResultDesc
        }

    // Atomically update order
    const order = await Order.findOneAndUpdate(
      { tracking: CheckoutRequestID },
      updateFields,
      { new: true }
    )

    if (!order) {
      console.warn('Order not found for CheckoutRequestID:', CheckoutRequestID)
    } else if (ResultCode === 0) {
      // 4️⃣ On success, mark products sold
      const updates = order.cart.map(item =>
        Product.findByIdAndUpdate(item.id, {
          sold:           true,
          reservedUntil: null
        })
      )
      await Promise.all(updates)
      console.log(`Products for order ${order.tracking} marked as sold`)
    } else {
      console.log(`Order ${order.tracking} updated to status failed`)
    }

    // 5️⃣ Always ACK Safaricom with 200 & result code 0
    return res.status(200).json({
      ResultCode:  0,
      ResultDesc: 'Success'
    })

  } catch (err) {
    console.error('Callback handler error:', err)
    // Still ACK so Daraja doesn’t retry repeatedly
    return res.status(200).json({
      ResultCode:  1,
      ResultDesc: 'Failed'
    })
  }
}
