// pages/api/products/[id].js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
import Auction from '../../../models/Auction'
import mongoose from 'mongoose'

// Keep response shape consistent across GET / PUT / PATCH
function serializeProduct(doc) {
  if (!doc) return null
  const obj = doc.toObject ? doc.toObject() : doc

  return {
    _id: String(obj._id),
    name: obj.name,
    description: obj.description || '',
    price: typeof obj.price === 'number' ? obj.price : toNumber(obj.price, 0),
    quantity: typeof obj.quantity === 'number' ? obj.quantity : toNumber(obj.quantity, 0),
    gender: obj.gender || null,
    ageRange: obj.ageRange || null,
    images: Array.isArray(obj.images) ? obj.images : [],
    video: obj.video || null,
    createdAt: obj.createdAt ? new Date(obj.createdAt).toISOString() : null,
    reservedUntil: obj.reservedUntil ? new Date(obj.reservedUntil).toISOString() : null,
    sold: !!obj.sold,
    source: obj.source || 'catalog'
  }
}

function toNumber(v, fallback = NaN) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    return Number.isFinite(n) ? n : fallback
  }
  return fallback
}

function normalizeSource(v) {
  return v === 'auction' ? 'auction' : 'catalog'
}

export default async function handler(req, res) {
  const { method } = req
  const { id } = req.query

  // Basic ID validation
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid product ID' })
  }

  await dbConnect()

  switch (method) {
    // --------------------------------------------------
    // READ
    // --------------------------------------------------
    case 'GET': {
      try {
        // If this is used publicly, you can allow short CDN caching:
        // res.setHeader('Cache-Control', 'public, s-maxage=10, stale-while-revalidate=30')
        // Admin-sensitive: keep no-store.
        res.setHeader('Cache-Control', 'no-store')

        const doc = await Product.findById(id).lean()
        if (!doc) return res.status(404).json({ error: 'Product not found' })
        return res.status(200).json(serializeProduct(doc))
      } catch (err) {
        console.error('GET /api/products/[id] error:', err)
        return res.status(500).json({ error: 'Server error' })
      }
    }

    // --------------------------------------------------
    // FULL UPDATE (admin edit page, etc.)
    // --------------------------------------------------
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
          sold,   // allow toggling archive/unarchive
          source  // 'catalog' | 'auction'
        } = req.body || {}

        const update = {}

        if (name !== undefined) update.name = name
        if (description !== undefined) update.description = description

        if (price !== undefined) {
          const priceNum = toNumber(price, NaN)
          if (!Number.isFinite(priceNum)) {
            return res.status(400).json({ error: 'Invalid price' })
          }
          update.price = priceNum
        }

        if (quantity !== undefined) {
          const qtyNum = toNumber(quantity, NaN)
          if (!Number.isFinite(qtyNum) || qtyNum < 0) {
            return res.status(400).json({ error: 'Invalid quantity' })
          }
          update.quantity = qtyNum
          // If admin sets quantity > 0, allow un-sold
          if (qtyNum > 0 && sold === undefined) {
            // do nothing, keep sold as-is unless provided
          }
        }

        if (gender !== undefined) update.gender = gender
        if (ageRange !== undefined) update.ageRange = ageRange
        if (images !== undefined) update.images = Array.isArray(images) ? images : []
        if (video !== undefined) update.video = video || null
        if (sold !== undefined) update.sold = !!sold
        if (source !== undefined) update.source = normalizeSource(source)

        const updated = await Product.findByIdAndUpdate(id, update, {
          new: true,
          runValidators: true
        })

        if (!updated) return res.status(404).json({ error: 'Product not found' })
        return res.status(200).json(serializeProduct(updated))
      } catch (err) {
        console.error('PUT /api/products/[id] error:', err)
        return res.status(500).json({ error: 'Server error' })
      }
    }

    // --------------------------------------------------
    // DELETE
    // --------------------------------------------------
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

    // --------------------------------------------------
    // PATCH – atomic stock decrement + auction totals update
    // --------------------------------------------------
    case 'PATCH': {
      try {
        const { decrementBy, ...rest } = req.body || {}

        // If we are decrementing stock, handle sale atomically
        if (decrementBy !== undefined) {
          const dec = toNumber(decrementBy, NaN)
          if (!Number.isFinite(dec) || dec <= 0) {
            return res.status(400).json({ error: 'Invalid decrementBy' })
          }

          // Atomic update:
          // - Only decrement if enough stock exists
          // - Mark sold if quantity hits 0
          // NOTE: This prevents overselling during concurrent checkouts.
          const updated = await Product.findOneAndUpdate(
            { _id: id, quantity: { $gte: dec } },
            [
              {
                $set: {
                  quantity: { $subtract: ['$quantity', dec] }
                }
              },
              {
                $set: {
                  sold: { $cond: [{ $lte: [{ $subtract: ['$quantity', dec] }, 0] }, true, '$sold'] }
                }
              }
            ],
            { new: true }
          )

          // If not updated, it means insufficient stock OR not found
          if (!updated) {
            const exists = await Product.exists({ _id: id })
            if (!exists) return res.status(404).json({ error: 'Product not found' })
            return res.status(409).json({ error: 'Insufficient stock' })
          }

          // Apply any extra partial updates (no stock movement beyond the atomic operation)
          // Keep this minimal: only apply allowed fields
          const allowed = {}
          if (rest.name !== undefined) allowed.name = rest.name
          if (rest.description !== undefined) allowed.description = rest.description
          if (rest.gender !== undefined) allowed.gender = rest.gender
          if (rest.ageRange !== undefined) allowed.ageRange = rest.ageRange
          if (rest.images !== undefined) allowed.images = Array.isArray(rest.images) ? rest.images : []
          if (rest.video !== undefined) allowed.video = rest.video || null
          if (rest.source !== undefined) allowed.source = normalizeSource(rest.source)

          let finalDoc = updated
          if (Object.keys(allowed).length) {
            finalDoc = await Product.findByIdAndUpdate(id, allowed, {
              new: true,
              runValidators: true
            })
          }

          // Update auction totals in one operation (no loops)
          // Decrease totalGoatsSupplied by `dec` for auctions containing this product
          await Auction.updateMany(
            { items: finalDoc._id },
            { $inc: { totalGoatsSupplied: -dec } }
          )

          // Prevent negatives (optional safety)
          await Auction.updateMany(
            { items: finalDoc._id, totalGoatsSupplied: { $lt: 0 } },
            { $set: { totalGoatsSupplied: 0 } }
          )

          return res.status(200).json(serializeProduct(finalDoc))
        }

        // No decrementBy → plain partial update (no stock movement)
        const update = {}

        if (rest.name !== undefined) update.name = rest.name
        if (rest.description !== undefined) update.description = rest.description

        if (rest.price !== undefined) {
          const priceNum = toNumber(rest.price, NaN)
          if (!Number.isFinite(priceNum)) return res.status(400).json({ error: 'Invalid price' })
          update.price = priceNum
        }

        if (rest.quantity !== undefined) {
          const qtyNum = toNumber(rest.quantity, NaN)
          if (!Number.isFinite(qtyNum) || qtyNum < 0) return res.status(400).json({ error: 'Invalid quantity' })
          update.quantity = qtyNum
          if (qtyNum === 0) update.sold = true
        }

        if (rest.gender !== undefined) update.gender = rest.gender
        if (rest.ageRange !== undefined) update.ageRange = rest.ageRange
        if (rest.images !== undefined) update.images = Array.isArray(rest.images) ? rest.images : []
        if (rest.video !== undefined) update.video = rest.video || null
        if (rest.sold !== undefined) update.sold = !!rest.sold
        if (rest.source !== undefined) update.source = normalizeSource(rest.source)

        const updated = await Product.findByIdAndUpdate(id, update, {
          new: true,
          runValidators: true
        })

        if (!updated) return res.status(404).json({ error: 'Product not found' })

        return res.status(200).json(serializeProduct(updated))
      } catch (err) {
        console.error('PATCH /api/products/[id] error:', err)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    // --------------------------------------------------
    // METHOD NOT ALLOWED
    // --------------------------------------------------
    default: {
      res.setHeader('Allow', ['GET', 'PUT', 'DELETE', 'PATCH'])
      return res.status(405).json({ error: `Method ${method} Not Allowed` })
    }
  }
}
