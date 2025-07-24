// pages/api/orders/index.js
import dbConnect from '../../../lib/mongodb'
import Order      from '../../../models/Order'
import { nanoid } from 'nanoid'

export default async function handler(req, res) {
  const { method, body } = req
  await dbConnect()

  switch (method) {
    case 'GET': {
      try {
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
        const {
          user,
          customerName,
          phone,
          address,
          cart,
          total,
          paid,
          balance,
          tracking: clientTracking,
          status:   clientStatus
        } = body

        if (!customerName || !phone) {
          return res.status(400).json({ error: 'Missing customerName or phone' })
        }
        if (!address || typeof address !== 'string') {
          return res.status(400).json({ error: 'Missing or invalid address' })
        }
        if (!Array.isArray(cart) || cart.length === 0) {
          return res.status(400).json({ error: 'Cart must be a non‑empty array' })
        }
        if (
          typeof total   !== 'number' ||
          typeof paid    !== 'number' ||
          typeof balance !== 'number'
        ) {
          return res.status(400).json({ error: 'total, paid, and balance must be numbers' })
        }

        const tracking = clientTracking || `CO_${nanoid(8)}`
        const orderData = {
          customerName,
          phone,
          address,
          cart,
          total,
          paid,
          balance,
          tracking,
          ...(clientStatus ? { status: clientStatus } : {})
        }
        if (user) orderData.user = user

        const order = await Order.create(orderData)
        return res.status(201).json(order)
      } catch (err) {
        console.error('Error creating order:', err)
        return res.status(400).json({ error: err.message })
      }
    }

    default:
      res.setHeader('Allow', ['GET', 'POST'])
      // <-- use backticks here!
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
