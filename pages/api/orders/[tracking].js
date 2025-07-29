// pages/api/orders/[tracking].js

import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'
// fetch is global in Next.js (Node 18+)

const WH_APP_API_URL = 'https://api.infobip.com/whatsapp/1/message/text'

export default async function handler(req, res) {
  const {
    query: { tracking },
    method,
    body = {}
  } = req

  await dbConnect()

  // === GET current status, paid, balance ===
  if (method === 'GET') {
    try {
      const order = await Order.findOne({ tracking }).lean()
      if (!order) {
        return res.status(404).json({ error: 'Order not found' })
      }
      return res.status(200).json({
        status:       order.status,
        paid:         order.paid,
        balance:      order.balance ?? 0,
        phone:        order.phone,
        customerName: order.customerName,
        failedReason: order.failedReason || null,
      })
    } catch (err) {
      console.error('Error fetching order:', err)
      return res.status(500).json({ error: 'Internal server error' })
    }
  }

  // === PATCH: update status / paid, gate delivered behind balance ===
  if (method === 'PATCH') {
    try {
      const { status, newTracking, paid } = body

      // 1) load the order
      const order = await Order.findOne({ tracking })
      if (!order) {
        return res.status(404).json({ error: 'Order not found' })
      }

      // 2) allow changing tracking
      if (newTracking) {
        order.tracking = newTracking
      }

      // 3) update payment if provided
      if (typeof paid === 'number') {
        order.paid    = paid
        order.balance = order.total - paid
      }

      // 4) determine next status
      let next = status
      // clicking “delivered” while there’s still a balance → go to balance_due
      if (next === 'delivered' && order.balance > 0) {
        next = 'balance_due'
      }
      // if they finally pay off the last penny while in balance_due → deliver
      if (next === 'balance_due' && order.balance === 0) {
        next = 'delivered'
      }
      order.status = next

      await order.save()

      // 5) pick the WhatsApp prompt
      const templates = {
        packed:           `👍 Hi ${order.customerName}, your order (${order.tracking}) has just been *packed*. We’ll let you know when it’s out for delivery!`,
        out_for_delivery: `🚚 Hi ${order.customerName}, good news! Your order (${order.tracking}) is now *out for delivery*.`,
        balance_due:      `💳 Hi ${order.customerName}, you have a remaining balance of KSH ${order.balance} on order ${order.tracking}. Please complete payment by replying with your PIN.`,
        delivered:        `🎉 Hi ${order.customerName}, your order (${order.tracking}) has been *delivered*. Thank you for completing your payment!`
      }
      const text =
        templates[order.status] ||
        `ℹ️ Hi ${order.customerName}, your order (${order.tracking}) status is now: *${order.status.replace(/_/g,' ')}*.`

      // 6) send the WhatsApp prompt
      await fetch(WH_APP_API_URL, {
        method: 'POST',
        headers: {
          'Authorization': `App ${process.env.INFOBIP_API_KEY}`,
          'Content-Type':  'application/json'
        },
        body: JSON.stringify({
          from:    process.env.INFOBIP_WHATSAPP_FROM,
          to:      order.phone,
          content: { text }
        })
      })

      return res.status(200).json(order)
    } catch (err) {
      console.error('Error updating order or sending WhatsApp:', err)
      return res.status(500).json({ error: 'Internal server error' })
    }
  }

  // everything else is not allowed
  res.setHeader('Allow', ['GET','PATCH'])
  return res.status(405).end(`Method ${method} Not Allowed`)
}
