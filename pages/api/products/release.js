// pages/api/products/release.js
import dbConnect from '../../../lib/mongodb'
import Product   from '../../../models/Product'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  const { id } = req.body
  if (!id) return res.status(400).json({ error: 'Missing id' })

  await dbConnect()

  try {
    const updated = await Product.findByIdAndUpdate(
      id,
      { reservedUntil: null },
      { new: true }
    ).lean()

    if (!updated) {
      return res.status(404).json({ error: 'Product not found' })
    }

    return res.status(200).json({ success: true })
  } catch (err) {
    console.error('Failed to release reservation:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
