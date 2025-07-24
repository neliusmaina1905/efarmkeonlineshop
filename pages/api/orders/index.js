// pages/api/orders/index.js
import dbConnect from '../../../lib/mongodb'
import Order      from '../../../models/Order'
import { nanoid } from 'nanoid'

export default async function handler(req, res) {
  await dbConnect()
  const { method } = req

  switch (method) {
    case 'GET':
      try {
        // return all orders, most recent first, including items for admin view
        const orders = await Order.find({})
          .sort({ placedAt: -1 })
        return res.status(200).json(orders)
      } catch (err) {
        console.error('Error fetching orders:', err)
        return res.status(500).json({ error: 'Internal server error' })
      }

    case 'POST':
      try {
        const {
          user,
          customerName,
          phone,
          county,
          transportFee,
          items,
          total,
          paid,
          balance
        } = req.body

        // required fields validation
        if (
          !customerName ||
          !phone ||
          !county ||
          !Array.isArray(items) ||
          items.length === 0
        ) {
          return res.status(400).json({ error: 'Missing required order data' })
        }
        if (
          typeof transportFee !== 'number' ||
          typeof total        !== 'number' ||
          typeof paid         !== 'number' ||
          typeof balance      !== 'number'
        ) {
          return res.status(400).json({ error: 'Invalid numeric values' })
        }

        // generate unique tracking code
        const tracking = `ws_CO_${nanoid()}`

        const orderData = {
          tracking,
          user,
          customerName,
          phone,
          county,
          transportFee,
          items,
          total,
          paid,
          balance
        }

        const order = await Order.create(orderData)
        return res.status(201).json(order)
      } catch (err) {
        console.error('Error creating order:', err)
        return res.status(500).json({ error: 'Order creation failed' })
      }

    default:
      res.setHeader('Allow', ['GET', 'POST'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
