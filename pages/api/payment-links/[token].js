// pages/api/payment-links/[token].js
import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'

export default async function handler(req, res) {
  const { token } = req.query
  if (!token) return res.status(400).json({ error: 'Missing token' })
  try {
    await dbConnect()
    const order = await Order.findOne({ paymentLinkToken: token }).lean()
    if (!order) return res.status(404).json({ error: 'Not found' })

    if (order.paymentLinkExpires && new Date(order.paymentLinkExpires).getTime() < Date.now()) {
      return res.status(410).json({ error: 'Expired' })
    }

    // minimal public shape
    const pub = {
      id: order._id.toString(),
      customerName: order.customerName,
      phone: order.phone,
      county: order.county || null,
      town: order.town || null,
      cart: order.cart || [],
      total: order.total || 0,
      status: order.status,
      source: order.source || 'catalog',
      meta: order.meta || {},
      createdAt: order.placedAt
    }
    res.status(200).json(pub)
  } catch (e) {
    console.error('token lookup error', e)
    res.status(500).json({ error: 'Server error' })
  }
}
