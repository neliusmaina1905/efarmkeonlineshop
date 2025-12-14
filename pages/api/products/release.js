// pages/api/products/release.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  const { id } = req.body || {}

  if (!id || !mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Valid product id is required' })
  }

  await dbConnect()

  try {
    // ✅ Atomic: only clear if currently reserved (reservedUntil not null)
    // Optional: also ensure not sold
    const updated = await Product.findOneAndUpdate(
      { _id: id, reservedUntil: { $ne: null }, sold: { $ne: true } },
      { $set: { reservedUntil: null } },
      { new: true }
    ).lean()

    if (!updated) {
      // Not found OR not reserved OR already sold
      return res.status(200).json({
        success: true,
        released: false,
        message: 'Nothing to release (not reserved / sold / not found).'
      })
    }

    return res.status(200).json({ success: true, released: true })
  } catch (err) {
    console.error('Failed to release reservation:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
