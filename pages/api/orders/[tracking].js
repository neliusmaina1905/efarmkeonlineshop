// pages/api/orders/[tracking].js

import dbConnect from '../../../lib/mongodb'
import Order      from '../../../models/Order'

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
        // use .lean() so we get a plain JS object
        const order = await Order.findOne({ tracking }).lean()
        if (!order) {
          return res.status(404).json({ error: 'Order not found' })
        }
        // return everything the tracking page needs,
        // ensure balance is never undefined
        return res.status(200).json({
          status:       order.status,
          failedReason: order.failedReason || null,
          phone:        order.phone,
          balance:      order.balance ?? 0,      // <-- never undefined
          customerName: order.customerName,
        })
      } catch (error) {
        console.error('Error fetching order:', error)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    case 'PATCH': {
      try {
        const allowed = ['packed', 'out_for_delivery', 'delivered']
        const { status } = body || {}
        if (!allowed.includes(status)) {
          return res.status(400).json({ error: 'Invalid status' })
        }
        const order = await Order.findOneAndUpdate(
          { tracking },
          { status },
          { new: true }
        )
        if (!order) {
          return res.status(404).json({ error: 'Order not found' })
        }
        return res.status(200).json(order)
      } catch (error) {
        console.error('Error updating order status:', error)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    default:
      res.setHeader('Allow', ['GET', 'PATCH'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
