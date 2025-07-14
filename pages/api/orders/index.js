// pages/api/orders/index.js
import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'
import Product from '../../../models/Product'

export default async function handler(req, res) {
  const { method, body } = req

  await dbConnect()

  switch (method) {
    case 'GET': {
      try {
        // Fetch all orders, most recent first
        const orders = await Order.find({})
          .sort({ placedAt: -1 })
          .select('tracking customerName phone status placedAt')
        return res.status(200).json(orders)
      } catch (err) {
        console.error('Error fetching orders:', err)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    case 'POST': {
      try {
        // 1) Create the new order
        // Expect body to include at least: customerName, phone, address, cart (array of { id, quantity, ... })
        const order = await Order.create({
          ...body,
          placedAt: new Date()
        })

        // 2) Mark each product in the cart as sold + clear its reservation
        const updates = order.cart.map(item =>
          Product.findByIdAndUpdate(item.id, {
            sold: true,
            reservedUntil: null
          })
        )
        await Promise.all(updates)

        // 3) Return the created order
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
