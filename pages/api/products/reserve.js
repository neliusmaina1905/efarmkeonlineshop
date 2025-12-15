// pages/api/products/reserve.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

const MIN_EXPIRES_SEC = 30
const MAX_EXPIRES_SEC = 15 * 60 // 15 minutes

export default async function handler(req, res) {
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

  const expiresSec = Math.min(MAX_EXPIRES_SEC, Math.max(MIN_EXPIRES_SEC, exp))
  const now = Date.now()
  const reservedUntil = new Date(now + expiresSec * 1000)

  try {
    /**
     * ✅ STRICT RESERVE RULE
     * - AUCTION ONLY
     * - MUST be reserveEnabled
     */
    const updated = await Product.findOneAndUpdate(
      {
        _id: id,
        source: 'auction',
        reserveEnabled: true,
        sold: { $ne: true },
        quantity: { $gt: 0 },
        $or: [
          { reservedUntil: null },
          { reservedUntil: { $lte: new Date(now) } },
        ],
      },
      { $set: { reservedUntil } },
      { new: true }
    ).lean()

    if (!updated) {
      const current = await Product.findById(id)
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
      expiresIn: expiresSec,
    })
  } catch (err) {
    console.error('Failed to reserve product:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
