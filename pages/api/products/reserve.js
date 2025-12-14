// pages/api/products/reserve.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

const MIN_EXPIRES_SEC = 30
const MAX_EXPIRES_SEC = 15 * 60 // 15 minutes

export default async function handler(req, res) {
  // Mutations should never be cached
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  await dbConnect()

  const { id, expiresIn } = req.body || {}

  if (!id || !mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Valid product id is required' })
  }

  const exp = Number(expiresIn)
  if (!Number.isFinite(exp)) {
    return res.status(400).json({ error: 'expiresIn must be a number (seconds)' })
  }

  // clamp to sane limits
  const expiresSec = Math.min(MAX_EXPIRES_SEC, Math.max(MIN_EXPIRES_SEC, exp))

  const now = Date.now()
  const reservedUntil = new Date(now + expiresSec * 1000)

  try {
    /**
     * ✅ Atomic reserve:
     * - must not be sold
     * - must have stock > 0
     * - must be unreserved OR reservation expired
     */
    const updated = await Product.findOneAndUpdate(
      {
        _id: id,
        sold: { $ne: true },
        quantity: { $gt: 0 },
        $or: [
          { reservedUntil: null },
          { reservedUntil: { $lte: new Date(now) } }
        ]
      },
      { $set: { reservedUntil } },
      { new: true }
    ).lean()

    if (!updated) {
      // Could be: not found, sold, out of stock, or currently reserved by someone else
      const current = await Product.findById(id)
        .select('reservedUntil sold quantity')
        .lean()

      if (!current) return res.status(404).json({ error: 'Product not found' })

      if (current.sold) {
        return res.status(409).json({ error: 'Product already sold' })
      }

      if ((current.quantity ?? 0) <= 0) {
        return res.status(409).json({ error: 'Out of stock' })
      }

      if (current.reservedUntil && new Date(current.reservedUntil).getTime() > now) {
        return res.status(409).json({
          error: 'Product is currently reserved',
          reservedUntil: new Date(current.reservedUntil).toISOString()
        })
      }

      return res.status(409).json({ error: 'Unable to reserve product' })
    }

    return res.status(200).json({
      reservedUntil: new Date(updated.reservedUntil).toISOString(),
      expiresIn: expiresSec
    })
  } catch (err) {
    console.error('Failed to reserve product:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
