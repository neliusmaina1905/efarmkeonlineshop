// pages/api/orders/[tracking].js

import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'

const WH_APP_API_URL = 'https://api.infobip.com/whatsapp/1/message/text'

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0
}

export default async function handler(req, res) {
  const {
    query: { tracking },
    method,
    body,
  } = req

  await dbConnect()

  // normalize route param (Next can give string | string[])
  const trackingParam = Array.isArray(tracking) ? tracking[0] : tracking
  const trackingStr = isNonEmptyString(trackingParam) ? trackingParam.trim() : ''

  // --- helpers ----------------------------------------------------

  // find one order by _id OR by tracking field (lean)
  const findOrderLean = async () => {
    let order = null

    // Try _id lookup first (only if it looks like an ObjectId)
    try {
      order = await Order.findById(trackingStr).lean()
    } catch (e) {
      // ignore cast errors
    }

    // Fall back to tracking only if we have a real tracking string
    if (!order && trackingStr) {
      order = await Order.findOne({ tracking: trackingStr }).lean()
    }

    return order
  }

  // update one order by _id OR by tracking field and return the updated doc
  const updateOrder = async (update) => {
    let order = null

    try {
      order = await Order.findByIdAndUpdate(trackingStr, update, { new: true })
    } catch (e) {
      // ignore cast errors
    }

    if (!order && trackingStr) {
      order = await Order.findOneAndUpdate(
        { tracking: trackingStr },
        update,
        { new: true },
      )
    }

    return order
  }

  // --- methods ----------------------------------------------------

  switch (method) {
    case 'GET': {
      try {
        if (!trackingStr) {
          return res.status(400).json({ error: 'Missing tracking/id' })
        }

        const order = await findOrderLean()
        if (!order) {
          return res.status(404).json({ error: 'Order not found' })
        }

        return res.status(200).json({
          status: order.status,
          paid: order.paid,
          failedReason: order.failedReason || null,
          phone: order.phone,
          balance: order.balance ?? 0,
          customerName: order.customerName,
        })
      } catch (error) {
        console.error('Error fetching order:', error)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    case 'PATCH': {
      try {
        if (!trackingStr) {
          return res.status(400).json({ error: 'Missing tracking/id' })
        }

        const { status, newTracking, paid } = body || {}

        const update = {}
        if (isNonEmptyString(newTracking)) update.tracking = newTracking.trim()
        if (isNonEmptyString(status)) update.status = status.trim()
        if (typeof paid === 'number') update.paid = paid

        if (Object.keys(update).length === 0) {
          return res.status(400).json({ error: 'No fields to update' })
        }

        // 1) update in DB (by _id OR by tracking)
        const order = await updateOrder(update)
        if (!order) {
          return res.status(404).json({ error: 'Order not found' })
        }

        // 2) decide message text based on new status
        const templates = {
          packed: `👍 Hi ${order.customerName}, your order (${order.tracking}) has just been *packed*. We’ll let you know when it’s out for delivery!`,
          out_for_delivery: `🚚 Hi ${order.customerName}, good news! Your order (${order.tracking}) is now *out for delivery*.`,
          delivered: `🎉 Hi ${order.customerName}, your order (${order.tracking}) has been *delivered*. Thank you for shopping with us!`,
        }

        const text =
          templates[order.status] ||
          `ℹ️ Hi ${order.customerName}, your order (${order.tracking}) status is now: *${String(
            order.status || '',
          ).replace(/_/g, ' ')}*.`

        // 3) send WhatsApp via Infobip (best-effort; do not fail the whole request)
        try {
          await fetch(WH_APP_API_URL, {
            method: 'POST',
            headers: {
              Authorization: `App ${process.env.INFOBIP_API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: process.env.INFOBIP_WHATSAPP_FROM,
              to: order.phone, // "2547xxxxxxxx"
              content: { text },
            }),
          })
        } catch (whErr) {
          console.error('Error sending WhatsApp notification:', whErr)
        }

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
