// pages/api/orders/index.js
import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'

export default async function handler(req, res) {
  const { method, body } = req

  await dbConnect()

  switch (method) {
    case 'GET': {
      try {
        // Fetch all orders, most recent first
        const orders = await Order.find({})
          .sort({ placedAt: -1 })
          .select('tracking customerName phone status placedAt user')
        return res.status(200).json(orders)
      } catch (err) {
        console.error('Error fetching orders:', err)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    case 'POST': {
      try {
        // Destructure only the fields you need (we no longer require `user`)
        const {
          customerName,
          phone,
          address,
          cart,
          tracking,
          status,
          placedAt
        } = body

        const order = await Order.create({
          customerName,
          phone,
          address,
          cart,
          tracking,
          status,
          placedAt: new Date(placedAt)
        })

        // Return the created order
        return res.status(201).json(order)
      } catch (err) {
        console.error('Error creating order:', err)
        return res.status(400).json({ error: err.message })
      }
    }

    default:
      res.setHeader('Allow', ['GET', 'POST'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
