// pages/api/products/[id].js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  const { id } = req.query

  // Validate MongoDB ObjectId
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid product ID' })
  }

  await dbConnect()

  switch (req.method) {
    case 'GET':
      try {
        const doc = await Product.findById(id).lean()
        if (!doc) {
          return res.status(404).json({ error: 'Product not found' })
        }

        const product = {
          _id:           doc._id.toString(),
          name:          doc.name,
          description:   doc.description,
          price:         doc.price,
          images:        doc.images || [],
          video:         doc.video || null,
          createdAt:     doc.createdAt.toISOString(),
          reservedUntil: doc.reservedUntil?.toISOString() || null,
          sold:          Boolean(doc.sold),
        }

        return res.status(200).json(product)
      } catch (err) {
        console.error('GET /api/products/[id] error:', err)
        return res.status(500).json({ error: 'Internal server error' })
      }

    case 'DELETE':
      try {
        const deleted = await Product.findByIdAndDelete(id)
        if (!deleted) {
          return res.status(404).json({ error: 'Product not found' })
        }
        // Return 204 No Content on successful delete
        return res.status(204).end()
      } catch (err) {
        console.error('DELETE /api/products/[id] error:', err)
        return res.status(500).json({ error: 'Internal server error' })
      }

    default:
      // Only allow GET and DELETE
      res.setHeader('Allow', ['GET', 'DELETE'])
      return res
        .status(405)
        .json({ error: `Method ${req.method} Not Allowed` })
  }
}
