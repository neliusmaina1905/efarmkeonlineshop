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

        const now = new Date()
        const reservedUntil = new Date(Date.now() + RESERVE_SECONDS * 1000)

        // ✅ FIX 1: self-heal expired reservations globally
        // prevents "stuck reserved" items from blocking new checkouts
        await Product.updateMany(
          { reservedUntil: { $lt: now } },
          { $set: { reservedUntil: null } }
        )

        // ---- reserve inventory atomically (per item) ----
        for (const item of cart) {
          const productId = item?.id
          const qty = Number(item?.quantity || 0)

          if (!mongoose.isValidObjectId(productId) || !Number.isFinite(qty) || qty <= 0) {
            // release anything already reserved
            if (reservedIds.length) {
              await Product.updateMany(
                { _id: { $in: reservedIds } },
                { $set: { reservedUntil: null } }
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
            { new: true }
          ).lean()

          if (!updated) {
            // release previously reserved items
            if (reservedIds.length) {
              await Product.updateMany(
                { _id: { $in: reservedIds } },
                { $set: { reservedUntil: null } }
              )
            }

            // ✅ Better debug: tell which product failed (safe to expose id + qty)
            return res.status(409).json({
              error: 'One or more items are out of stock or reserved',
              failedItem: { id: String(productId), qty },
            })
          }

          reservedIds.push(updated._id)
        }

        // ---- create order AFTER reservation ----
        // ✅ FIX 2: never store "INIT"; also omit field before STK (undefined / missing field)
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

          reservedUntil, // order-level hold timeout
          inventoryDeducted: false,
        }

        const order = await Order.create(orderData)
        return res.status(201).json(order)
      } catch (err) {
        console.error(err)

        // release anything reserved if order creation failed
        try {
          if (reservedIds.length) {
            await Product.updateMany(
              { _id: { $in: reservedIds } },
              { $set: { reservedUntil: null } }
            )
          }
        } catch (releaseErr) {
          console.error('Failed to release reserved items after error:', releaseErr)
        }

        return res.status(400).json({ error: err.message || 'Bad request' })
      }
    }

    default:
      res.setHeader('Allow', ['GET', 'POST'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
