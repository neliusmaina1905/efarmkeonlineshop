// pages/api/products/[id].js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  const { method } = req
  const { id }     = req.query

  // Validate ID
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid product ID' })
  }

  await dbConnect()

  switch (method) {
    case 'GET': {
      try {
        const doc = await Product.findById(id).lean()
        if (!doc) return res.status(404).json({ error: 'Product not found' })

        return res.status(200).json({
          _id:           doc._id.toString(),
          name:          doc.name,
          description:   doc.description || '',
          price:         doc.price,
          quantity:      doc.quantity ?? 0,
          gender:        doc.gender || null,
          ageRange:      doc.ageRange || null,
          images:        doc.images || [],
          video:         doc.video || null,
          createdAt:     doc.createdAt?.toISOString?.() || null,
          reservedUntil: doc.reservedUntil?.toISOString?.() || null,
          sold:          !!doc.sold,
          source:        doc.source || 'catalog',
        })
      } catch (err) {
        console.error('GET /api/products/[id] error:', err)
        return res.status(500).json({ error: 'Server error' })
      }
    }

    case 'PUT': {
      try {
        const {
          name,
          description,
          price,
          quantity,
          gender,
          ageRange,
          images,
          video,
          sold,    // ⬅️ allow toggling archive/unarchive
          source,  // ⬅️ keep/update 'catalog' | 'auction' if you pass it
        } = req.body || {}

        // Build update object only with provided fields
        const update = {
          ...(name        !== undefined ? { name } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(price       !== undefined ? { price } : {}),
          ...(quantity    !== undefined ? { quantity } : {}),
          ...(gender      !== undefined ? { gender } : {}),
          ...(ageRange    !== undefined ? { ageRange } : {}),
          ...(images      !== undefined ? { images } : {}),
          ...(video       !== undefined ? { video } : {}),
          ...(sold        !== undefined ? { sold: !!sold } : {}),
          ...(source      !== undefined ? { source } : {}),
        }

        const updated = await Product.findByIdAndUpdate(
          id,
          update,
          { new: true, runValidators: true }
        ).lean()

        if (!updated) return res.status(404).json({ error: 'Product not found' })

        return res.status(200).json({
          _id:           updated._id.toString(),
          name:          updated.name,
          description:   updated.description || '',
          price:         updated.price,
          quantity:      updated.quantity,
          gender:        updated.gender || null,
          ageRange:      updated.ageRange || null,
          images:        updated.images || [],
          video:         updated.video || null,
          createdAt:     updated.createdAt?.toISOString?.() || null,
          reservedUntil: updated.reservedUntil?.toISOString?.() || null,
          sold:          !!updated.sold,
          source:        updated.source || 'catalog',
        })
      } catch (err) {
        console.error('PUT /api/products/[id] error:', err)
        return res.status(500).json({ error: 'Server error' })
      }
    }

    case 'DELETE': {
      try {
        const deleted = await Product.findByIdAndDelete(id)
        if (!deleted) return res.status(404).json({ error: 'Product not found' })
        return res.status(204).end()
      } catch (err) {
        console.error('DELETE /api/products/[id] error:', err)
        return res.status(500).json({ error: 'Server error' })
      }
    }

    case 'PATCH': {
      try {
        const { decrementBy } = req.body || {}
        if (typeof decrementBy !== 'number' || decrementBy < 0) {
          return res.status(400).json({ error: 'decrementBy must be a non-negative number' })
        }

        const product = await Product.findById(id)
        if (!product) return res.status(404).json({ error: 'Product not found' })

        product.quantity = Math.max(0, (product.quantity || 0) - decrementBy)
        await product.save()

        return res.status(200).json({ _id: product._id.toString(), quantity: product.quantity })
      } catch (err) {
        console.error('PATCH /api/products/[id] error:', err)
        return res.status(500).json({ error: 'Server error' })
      }
    }

    default:
      res.setHeader('Allow', ['GET', 'PUT', 'DELETE', 'PATCH'])
      return res.status(405).json({ error: `Method ${method} Not Allowed` })
  }
}
