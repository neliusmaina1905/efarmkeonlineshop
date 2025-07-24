// pages/api/orders/index.js
import dbConnect from '../../../lib/mongodb'
import Order      from '../../../models/Order'

export default async function handler(req, res) {
  const { method, body } = req
  await dbConnect()

  switch (method) {
    case 'GET': {
      try {
        // Fetch all orders, most recent first, including full cart and address parts
        const orders = await Order.find({})
          .sort({ placedAt: -1 })
        return res.status(200).json(orders)
      } catch (err) {
        console.error('Error fetching orders:', err)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    case 'POST': {
      try {
        // Destructure everything we need from the body
        const {
          user,
          customerName,
          phone,
          county,
          constituency,
          ward,
          town,
          cart,
          tracking,
          status,
          placedAt,
          total,
          paid,
          balance,
        } = body

        // Validate required fields
        if (!phone || typeof paid !== 'number') {
          return res.status(400).json({ error: 'Missing phone or paid amount' })
        }
        if (typeof total !== 'number' || typeof balance !== 'number') {
          return res.status(400).json({ error: 'Missing total or balance' })
        }
        if (
          !county ||
          !constituency ||
          !ward ||
          !town
        ) {
          return res.status(400).json({ error: 'Missing delivery address parts' })
        }

        // Build order document
        const orderData = {
          customerName,
          phone,
          // now storing structured address
          county,
          constituency,
          ward,
          town,
          cart,       // your array of items (with name, gender, ageRange, price, quantity…)
          tracking,
          status,
          placedAt: placedAt ? new Date(placedAt) : new Date(),
          total,
          paid,
          balance,
        }
        if (user) {
          orderData.user = user
        }

        // Persist to Mongo
        const order = await Order.create(orderData)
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
