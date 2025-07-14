// pages/api/products/reserve.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  await dbConnect()

  const { id, expiresIn } = req.body
  if (!id || typeof expiresIn !== 'number') {
    return res.status(400).json({ error: 'Missing id or expiresIn' })
  }

  // reserveUntil = now + expiresIn seconds
  const reservedUntil = new Date(Date.now() + expiresIn * 1000)

  try {
    const updated = await Product.findByIdAndUpdate(
      id,
      { reservedUntil },
      { new: true }
    ).lean()

    if (!updated) {
      return res.status(404).json({ error: 'Product not found' })
    }

    return res
      .status(200)
      .json({ reservedUntil: updated.reservedUntil.toISOString() })
  } catch (err) {
    console.error('Failed to reserve product:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
