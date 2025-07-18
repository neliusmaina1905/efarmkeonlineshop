// pages/api/orders/user.js

import dbConnect from '../../../lib/mongodb'
import Order      from '../../../models/Order'

export default async function handler(req, res) {
  const { method } = req

  // Only GET is allowed
  if (method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end(`Method ${method} Not Allowed`)
  }

  try {
    await dbConnect()

    // Return every order (no user filter for now)
    const orders = await Order
      .find({})
      .sort({ placedAt: -1 })
      .select('tracking status placedAt')

    return res.status(200).json(orders)
  } catch (err) {
    console.error('Error fetching user orders:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
