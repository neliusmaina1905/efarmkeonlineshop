// pages/api/products/reserve.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

const FIXED_EXPIRES_SEC = 5 * 60 // 🔒 5 minutes hard limit

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  await dbConnect()

  const { productId } = req.body || {}

  if (!productId || !mongoose.isValidObjectId(productId)) {
    return res.status(400).json({ error: 'Valid productId is required' })
  }

  const now = Date.now()
  const reservedUntil = new Date(now + FIXED_EXPIRES_SEC * 1000)

  try {
    /**
     * 🔒 STRICT RESERVE RULES
     * - auction only
     * - reserveEnabled must be true
     * - not sold
     * - quantity > 0
     * - not already reserved (or reservation expired)
     */
    const updated = await Product.findOneAndUpdate(
      {
        _id: productId,
        source: 'auction',
        reserveEnabled: true,
        sold: { $ne: true },
        quantity: { $gt: 0 },
        $or: [
          { reservedUntil: null },
          { reservedUntil: { $lte: new Date(now) } },
        ],
      },
      {
        $set: {
          reservedUntil,
          reservedAt: new Date(now),
        },
      },
      { new: true }
    ).lean()

    if (!updated) {
      const current = await Product.findById(productId)
        .select('source reserveEnabled reservedUntil sold quantity')
        .lean()

      if (!current) {
        return res.status(404).json({ error: 'Product not found' })
      }

      if (current.source !== 'auction') {
        return res.status(403).json({
          error: 'Reserve is only allowed for auction goats',
        })
      }

      if (current.reserveEnabled !== true) {
        return res.status(403).json({
          error: 'Reserve is not enabled for this auction goat',
        })
      }

      if (current.sold) {
        return res.status(409).json({ error: 'Product already sold' })
      }

      if ((current.quantity ?? 0) <= 0) {
        return res.status(409).json({ error: 'Out of stock' })
      }

      if (
        current.reservedUntil &&
        new Date(current.reservedUntil).getTime() > now
      ) {
        return res.status(409).json({
          error: 'Product is currently reserved',
          reservedUntil: new Date(current.reservedUntil).toISOString(),
        })
      }

      return res.status(409).json({ error: 'Unable to reserve product' })
    }

    return res.status(200).json({
      reservedUntil: updated.reservedUntil.toISOString(),
      expiresIn: FIXED_EXPIRES_SEC,
    })
  } catch (err) {
    console.error('Failed to reserve product:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
