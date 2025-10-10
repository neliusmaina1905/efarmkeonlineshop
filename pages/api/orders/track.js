// pages/api/orders/track.js
import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end('Method Not Allowed')
  }
  const { tracking } = req.query
  if (!tracking) return res.status(400).json({ error: 'tracking is required' })

  await dbConnect()
  const order = await Order.findOne({ tracking }).lean()
  if (!order) return res.status(404).json({ error: 'Order not found' })

  return res.status(200).json({
    status:       order.status,
    paid:         order.paid ?? order.paidAmount ?? 0,
    balance:      order.balance ?? Math.max((order.total ?? 0) - (order.paid ?? order.paidAmount ?? 0), 0),
    failedReason: order.failedReason || null,
    phone:        order.phone,
    customerName: order.customerName,
  })
}
