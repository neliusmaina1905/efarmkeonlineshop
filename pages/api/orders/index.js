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
        // Return all orders (with full cart & address) most recent first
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
        // Pull exactly what checkout.js is sending
        const {
          user,
          customerName,
          phone,
          address,       // ← now a single string: "town, ward, constituency, county"
          cart,          // ← array of items (with gender, ageRange, price, quantity…)
          total,
          paid,
          balance,
          tracking: clientTracking,   // ← optional, for M‑Pesa flow
          status:   clientStatus      // ← optional, for card flow
        } = body

        // Basic validation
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

        // Use the client’s tracking if provided (e.g. STK RequestID), otherwise generate one
        const tracking = clientTracking || `CO_${nanoid(8)}`

        // Build the document; let mongoose defaults fill placedAt & status if you didn't supply
        const orderData = {
          customerName,
          phone,
          address,
          cart,
          total,
          paid,
          balance,
          tracking,
          // only override status if the client sent one (card flow sets 'paid')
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
      res.setHeader('Allow', ['GET','POST'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
