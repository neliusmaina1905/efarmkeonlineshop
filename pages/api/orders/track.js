// pages/api/orders/track.js
import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end('Method Not Allowed')
  }

  // prevent any caching of live tracking
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  const raw = req.query?.tracking
  const tracking = Array.isArray(raw) ? raw[0] : raw
  const trackingStr = isNonEmptyString(tracking) ? tracking.trim() : ''

  // block common bad values that could accidentally match null tracking orders
  if (
    !trackingStr ||
    trackingStr.toLowerCase() === 'null' ||
    trackingStr.toLowerCase() === 'undefined'
  ) {
    return res.status(400).json({ error: 'tracking is required' })
  }

  await dbConnect()

  const order = await Order.findOne({ tracking: trackingStr }).lean()
  if (!order) return res.status(404).json({ error: 'Order not found' })

  const paid = Number(order.paid ?? order.paidAmount ?? 0)
  const total = Number(order.total ?? 0)
  const balance =
    typeof order.balance === 'number'
      ? order.balance
      : Math.max(total - paid, 0)

  return res.status(200).json({
    status: order.status,
    paid,
    balance,
    failedReason: order.failedReason || null,
    phone: order.phone,
    customerName: order.customerName,
  })
}
