// pages/api/orders/index.js
import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'

export default async function handler(req, res) {
  await dbConnect()
  const { method, body } = req

  switch (method) {
    case 'GET': {
      try {
        const orders = await Order.find({}).sort({ placedAt: -1 })
        return res.status(200).json(orders)
      } catch (err) {
        console.error(err)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    case 'POST': {
      try {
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
          // capture optional extras you send from the UI
          source,
          paymentMethod,
          transportMeta,
        } = body

        // basic validations
        if (!phone || typeof paid !== 'number') {
          return res.status(400).json({ error: 'Missing phone or paid amount' })
        }
        if (typeof total !== 'number' || typeof balance !== 'number') {
          return res.status(400).json({ error: 'Missing total or balance' })
        }
        // Only county & town are mandatory; allow empty constituency/ward
        if (!county || !town) {
          return res.status(400).json({ error: 'County and town are required' })
        }
        if (!Array.isArray(cart) || cart.length === 0) {
          return res.status(400).json({ error: 'Cart must contain at least one item' })
        }

        // normalize/trim optionals
        const cs = (constituency || '').trim()
        const wd = (ward || '').trim()
        const tw = (town || '').trim()

        // compose a single address string (skip blanks cleanly)
        const address = [tw, wd, cs, county].filter(Boolean).join(', ')

        const orderData = {
          customerName,
          phone,
          address,
          county,
          constituency: cs,
          ward: wd,
          town: tw,
          cart,
          tracking,
          status: status || 'pending',
          placedAt: placedAt ? new Date(placedAt) : new Date(),
          total,
          paid,
          balance,
        }

        // persist optional fields if provided
        if (user) orderData.user = user
        if (source) orderData.source = source
        if (paymentMethod) orderData.paymentMethod = paymentMethod
        if (transportMeta) orderData.transportMeta = transportMeta

        const order = await Order.create(orderData)
        return res.status(201).json(order)
      } catch (err) {
        console.error(err)
        return res.status(400).json({ error: err.message })
      }
    }

    default:
      res.setHeader('Allow', ['GET','POST'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
