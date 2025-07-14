// pages/api/products/[id].js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'

export default async function handler(req, res) {
  const { id } = req.query
  await dbConnect()

  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end('Method Not Allowed')
  }

  try {
    const doc = await Product.findById(id).lean()
    if (!doc) {
      return res.status(404).json({ error: 'Not found' })
    }

    // Convert _id and dates to strings, include reservedUntil & sold
    const product = {
      _id:           doc._id.toString(),
      name:          doc.name,
      description:   doc.description,
      price:         doc.price,
      images:        doc.images || [],
      video:         doc.video || null,
      createdAt:     doc.createdAt.toISOString(),
      reservedUntil: doc.reservedUntil ? doc.reservedUntil.toISOString() : null,
      sold:          !!doc.sold,
    }

    return res.status(200).json(product)
  } catch (err) {
    console.error('Error in GET /api/products/[id]:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
