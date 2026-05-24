// pages/api/orders/index.js
import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  await dbConnect()
  const { method, body } = req

  switch (method) {
    case 'GET': {
      try {
        const orders = await Order.find({}).sort({ placedAt: -1 }).lean()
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
          source,
          paymentMethod,
          transportMeta,
        } = body || {}

        // ---- validations ----
        if (!customerName) {
          return res.status(400).json({ error: 'Missing customerName' })
        }
        if (!phone || typeof paid !== 'number') {
          return res.status(400).json({ error: 'Missing phone or paid amount' })
        }
        if (typeof total !== 'number' || typeof balance !== 'number') {
          return res.status(400).json({ error: 'Missing total or balance' })
        }

        // schema requires these
        if (!county || !constituency || !ward || !town) {
          return res.status(400).json({
            error: 'County, constituency, ward, and town are required',
          })
        }

        if (!Array.isArray(cart) || cart.length === 0) {
          return res.status(400).json({ error: 'Cart must contain at least one item' })
        }

        // IMPORTANT: schema enum is ['mpesa','link','cash']
        if (!paymentMethod) {
          return res.status(400).json({ error: 'paymentMethod is required' })
        }
        const pm = String(paymentMethod).toLowerCase()
        if (!['mpesa', 'link', 'cash'].includes(pm)) {
          return res.status(400).json({ error: 'Invalid paymentMethod' })
        }

        // ---- normalize address ----
        const cs = String(constituency || '').trim()
        const wd = String(ward || '').trim()
        const tw = String(town || '').trim()
        const address = [tw, wd, cs, county].filter(Boolean).join(', ')

        // âœ… NO RESERVATIONS:
        // just validate each cart item exists and has enough stock right now
        const qtyMap = {}
        for (const item of cart) {
          const productId = item?.id
          const qty = Number(item?.quantity || 0)

          if (!mongoose.isValidObjectId(productId) || !Number.isFinite(qty) || qty <= 0) {
            return res.status(400).json({
              error: 'Invalid cart item',
              failedItem: { id: String(productId || ''), qty },
            })
          }

          qtyMap[productId] = (qtyMap[productId] || 0) + qty
        }

        for (const [productId, totalQty] of Object.entries(qtyMap)) {
          const product = await Product.findById(productId)
            .select('quantity sold approved')
            .lean()

          if (!product) {
            return res.status(409).json({
              error: 'One or more items are out of stock',
              failedItem: { id: String(productId), qty: totalQty },
            })
          }

          if (product.sold === true || product.approved === false) {
            return res.status(409).json({
              error: 'One or more items are out of stock',
              failedItem: { id: String(productId), qty: totalQty },
            })
          }

          if (Number(product.quantity || 0) < totalQty) {
            return res.status(409).json({
              error: 'One or more items are out of stock',
              failedItem: { id: String(productId), qty: totalQty },
            })
          }
        }

        // âœ… Tracking rule:
        // never store "INIT"; omit tracking field until STK gives CheckoutRequestID
        const cleanedTracking =
          tracking && String(tracking).trim() && String(tracking).trim() !== 'INIT'
            ? String(tracking).trim()
            : undefined

        const orderData = {
          customerName,
          phone,
          address,
          county,
          constituency: cs,
          ward: wd,
          town: tw,
          cart,

          ...(cleanedTracking ? { tracking: cleanedTracking } : {}),

          status: status || 'pending',
          placedAt: placedAt ? new Date(placedAt) : new Date(),
          total,
          paid,
          balance,

          paymentMethod: pm,
          ...(source ? { source } : {}),
          ...(user ? { user } : {}),
          ...(transportMeta ? { transportMeta } : {}),

          inventoryDeducted: false,
        }

        const order = await Order.create(orderData)
        return res.status(201).json(order)
      } catch (err) {
        console.error(err)
        return res.status(400).json({ error: err.message || 'Bad request' })
      }
    }

    default:
      res.setHeader('Allow', ['GET', 'POST'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
