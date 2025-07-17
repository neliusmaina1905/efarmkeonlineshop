// pages/api/orders/[tracking].js

import dbConnect from '../../../lib/mongodb'
import Order      from '../../../models/Order'

export default async function handler(req, res) {
  const {
    query: { tracking },
    method,
  } = req

  if (method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end(`Method ${method} Not Allowed`)
  }

  try {
    await dbConnect()
    const order = await Order.findOne({ tracking })
    if (!order) {
      return res.status(404).json({ error: 'Order not found' })
    }

    // Only return status & failedReason
    return res.status(200).json({
      status:       order.status,
      failedReason: order.failedReason || null
    })
  } catch (error) {
    console.error('Error fetching order:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
