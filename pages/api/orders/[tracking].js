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

        // 1) load the existing order
        const order = await Order.findOne({ tracking })
        if (!order) {
          return res.status(404).json({ error: 'Order not found' })
        }

        // 2) apply any tracking update
        if (newTracking) {
          order.tracking = newTracking
        }

        // 3) apply any payment update
        if (typeof paid === 'number') {
          order.paid    = paid
          order.balance = order.total - paid
        }

        // 4) gate "delivered" behind any remaining balance
        let newStatus = status
        if (status === 'delivered' && order.balance > 0) {
          newStatus = 'balance_due'
        }
        order.status = newStatus

        await order.save()

        // 5) choose an outgoing WhatsApp template
        const templates = {
          packed:           
            `👍 Hi ${order.customerName}, your order (${order.tracking}) has just been *packed*. We’ll let you know when it’s out for delivery!`,
          out_for_delivery: 
            `🚚 Hi ${order.customerName}, good news! Your order (${order.tracking}) is now *out for delivery*.`,
          balance_due:
            `🔔 Hi ${order.customerName}, you have KSH ${order.balance} remaining. Please pay the balance on delivery.`,
          delivered:        
            `🎉 Hi ${order.customerName}, your order (${order.tracking}) has been *delivered*. Thank you for shopping with us!`,
        }
        const text = templates[newStatus] ||
                     `ℹ️ Hi ${order.customerName}, your order (${order.tracking}) status is now: *${newStatus.replace(/_/g,' ')}*.`

        // 6) send WhatsApp via Infobip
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

        // 7) return the updated order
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
