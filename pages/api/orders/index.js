// pages/api/orders/index.js
import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

const RESERVE_SECONDS = 10 * 60 // 10 minutes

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
      const reservedIds = []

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
        if (!phone || typeof paid !== 'number') {
          return res.status(400).json({ error: 'Missing phone or paid amount' })
        }
        if (typeof total !== 'number' || typeof balance !== 'number') {
          return res.status(400).json({ error: 'Missing total or balance' })
        }
        if (!county || !town) {
          return res.status(400).json({ error: 'County and town are required' })
        }
        if (!Array.isArray(cart) || cart.length === 0) {
          return res
            .status(400)
            .json({ error: 'Cart must contain at least one item' })
        }

        // ---- normalize address ----
        const cs = (constituency || '').trim()
        const wd = (ward || '').trim()
        const tw = (town || '').trim()
        const address = [tw, wd, cs, county].filter(Boolean).join(', ')

        // ---- reserve inventory atomically (per item) ----
        const now = new Date()
        const reservedUntil = new Date(Date.now() + RESERVE_SECONDS * 1000)

        for (const item of cart) {
          const productId = item?.id
          const qty = Number(item?.quantity || 0)

          if (
            !mongoose.isValidObjectId(productId) ||
            !Number.isFinite(qty) ||
            qty <= 0
          ) {
            // release anything already reserved
            if (reservedIds.length) {
              await Product.updateMany(
                { _id: { $in: reservedIds } },
                { $set: { reservedUntil: null } },
              )
            }
            return res.status(400).json({ error: 'Invalid cart item' })
          }

          // Reserve only if:
          // - not sold
          // - has enough quantity
          // - not reserved OR reservation expired
          const updated = await Product.findOneAndUpdate(
            {
              _id: productId,
              sold: { $ne: true },
              quantity: { $gte: qty },
              $or: [{ reservedUntil: null }, { reservedUntil: { $lt: now } }],
            },
            { $set: { reservedUntil } },
            { new: true },
          ).lean()

          if (!updated) {
            // release previously reserved items
            if (reservedIds.length) {
              await Product.updateMany(
                { _id: { $in: reservedIds } },
                { $set: { reservedUntil: null } },
              )
            }
            return res
              .status(409)
              .json({ error: 'One or more items are out of stock or reserved' })
          }

          reservedIds.push(updated._id)
        }

        // ---- create order AFTER reservation ----
        const orderData = {
          customerName,
          phone,
          address,
          county,
          constituency: cs,
          ward: wd,
          town: tw,
          cart,

          // ✅ FIX: tracking must be NULL before STK (never "INIT")
          tracking:
            tracking && String(tracking).trim() && String(tracking).trim() !== 'INIT'
              ? String(tracking).trim()
              : null,

          status: status || 'pending',
          placedAt: placedAt ? new Date(placedAt) : new Date(),
          total,
          paid,
          balance,

          // helpful fields for safety + debugging
          reservedUntil, // order-level hold timeout
          inventoryDeducted: false,
        }

        if (user) orderData.user = user
        if (source) orderData.source = source

        // IMPORTANT: your schema enum is ['mpesa','link','cash'] (no card)
        if (paymentMethod) orderData.paymentMethod = paymentMethod

        if (transportMeta) orderData.transportMeta = transportMeta

        const order = await Order.create(orderData)
        return res.status(201).json(order)
      } catch (err) {
        console.error(err)

        // release anything reserved if order creation failed
        try {
          if (reservedIds.length) {
            await Product.updateMany(
              { _id: { $in: reservedIds } },
              { $set: { reservedUntil: null } },
            )
          }
        } catch (releaseErr) {
          console.error(
            'Failed to release reserved items after error:',
            releaseErr,
          )
        }

        return res.status(400).json({ error: err.message || 'Bad request' })
      }
    }

    default:
      res.setHeader('Allow', ['GET', 'POST'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
