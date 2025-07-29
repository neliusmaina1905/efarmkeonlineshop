// pages/api/orders/[tracking].js

import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'
// fetch is global in Next.js (Node 18+)

const WH_APP_API_URL = 'https://api.infobip.com/whatsapp/1/message/text'

export default async function handler(req, res) {
  const {
    query: { tracking },
    method,
    body,
  } = req

  await dbConnect()

  switch (method) {
    case 'GET': {
      try {
        const order = await Order.findOne({ tracking }).lean()
        if (!order) {
          return res.status(404).json({ error: 'Order not found' })
        }
        return res.status(200).json({
          status:       order.status,
          paid:         order.paid,
          failedReason: order.failedReason || null,
          phone:        order.phone,
          balance:      order.balance ?? 0,
          customerName: order.customerName,
        })
      } catch (error) {
        console.error('Error fetching order:', error)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    case 'PATCH': {
      try {
        const { status, newTracking, paid } = body || {}
        const update = {}
        if (newTracking)             update.tracking = newTracking
        if (status)                  update.status   = status
        if (typeof paid === 'number') update.paid     = paid

        // 1) update in DB
        const order = await Order.findOneAndUpdate(
          { tracking },
          update,
          { new: true }
        )
        if (!order) {
          return res.status(404).json({ error: 'Order not found' })
        }

        // 2) decide message text based on new status
        const templates = {
          packed:           `👍 Hi ${order.customerName}, your order (${order.tracking}) has just been *packed*. We’ll let you know when it’s out for delivery!`,
          out_for_delivery: `🚚 Hi ${order.customerName}, good news! Your order (${order.tracking}) is now *out for delivery*.`,
          delivered:        `🎉 Hi ${order.customerName}, your order (${order.tracking}) has been *delivered*. Thank you for shopping with us!`,
        }
        const text = templates[order.status] ||
                     `ℹ️ Hi ${order.customerName}, your order (${order.tracking}) status is now: *${order.status.replace(/_/g,' ')}*.`

        // 3) send WhatsApp via Infobip
        await fetch(WH_APP_API_URL, {
          method: 'POST',
          headers: {
            'Authorization': `App ${process.env.INFOBIP_API_KEY}`,
            'Content-Type':  'application/json',
          },
          body: JSON.stringify({
            from:    process.env.INFOBIP_WHATSAPP_FROM,
            to:      order.phone, // international format, e.g. "2547xxxxxxxx"
            content: { text },
          }),
        })

        // 4) return the updated order object
        return res.status(200).json(order)
      } catch (error) {
        console.error('Error updating order or sending WhatsApp:', error)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    default:
      res.setHeader('Allow', ['GET', 'PATCH'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
