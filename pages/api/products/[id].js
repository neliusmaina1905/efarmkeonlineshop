// pages/api/products/[id].js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
import Auction from '../../../models/Auction'
import mongoose from 'mongoose'

// Helper to keep the response shape consistent
function serializeProduct(doc) {
  if (!doc) return null
  const obj = doc.toObject ? doc.toObject() : doc
  return {
    _id:           obj._id.toString(),
    name:          obj.name,
    description:   obj.description || '',
    price:         obj.price,
    quantity:      obj.quantity ?? 0,
    gender:        obj.gender || null,
    ageRange:      obj.ageRange || null,
    images:        obj.images || [],
    video:         obj.video || null,
    createdAt:     obj.createdAt?.toISOString?.() || null,
    reservedUntil: obj.reservedUntil?.toISOString?.() || null,
    sold:          !!obj.sold,
    source:        obj.source || 'catalog',
  }
}

export default async function handler(req, res) {
  const { method } = req
  const { id }     = req.query

  // Validate ID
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
        const doc = await Product.findById(id).lean()
        if (!doc) return res.status(404).json({ error: 'Product not found' })

        return res.status(200).json(serializeProduct(doc))
      } catch (err) {
        console.error('GET /api/products/[id] error:', err)
        return res.status(500).json({ error: 'Server error' })
      }
    }

    // --------------------------------------------------
    // FULL UPDATE (admin edit page etc.)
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
          source, // keep/update 'catalog' | 'auction'
        } = req.body || {}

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

        const updated = await Product.findByIdAndUpdate(id, update, {
          new: true,
          runValidators: true,
        })

        if (!updated) {
          return res.status(404).json({ error: 'Product not found' })
        }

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
        if (!deleted) {
          return res.status(404).json({ error: 'Product not found' })
        }
        return res.status(204).end()
      } catch (err) {
        console.error('DELETE /api/products/[id] error:', err)
        return res.status(500).json({ error: 'Server error' })
      }
    }

    // --------------------------------------------------
    // PATCH – centralised “sale” logic + auction sync
    // --------------------------------------------------
    case 'PATCH': {
      try {
        const { decrementBy, ...rest } = req.body || {}

        // If we are decrementing stock, load product, adjust qty,
        // mark as sold when it hits 0, and re-sync auction totals.
        if (typeof decrementBy === 'number') {
          const product = await Product.findById(id)
          if (!product) {
            return res.status(404).json({ error: 'Product not found' })
          }

          const currentQty = Number(product.quantity || 0)
          const decRaw     = Number(decrementBy)
          const dec        = Number.isFinite(decRaw)
            ? Math.max(0, decRaw)
            : 0

          // How many goats are actually being sold now
          const soldNow = Math.min(currentQty, dec)
          const newQty  = Math.max(0, currentQty - soldNow)
          product.quantity = newQty

          // Optional debug log – helps trace “313 → 0” if it ever appears again
          console.log('PATCH product sale', {
            productId: id,
            currentQty,
            decrementBy: dec,
            soldNow,
            newQty,
          })

          // If quantity is now zero, flag as sold
          if (newQty <= 0 && currentQty > 0) {
            product.sold = true
          }

          // Apply any other updates (if you ever pass them)
          Object.assign(product, rest)

          await product.save()

          // 🔁 RE-SYNC any auctions that reference this product.
          const auctions = await Auction.find({ items: product._id })

          for (const auction of auctions) {
            const aProducts = await Product.find({
              _id:  { $in: auction.items },
              sold: { $ne: true },
            }).select('quantity sold')

            const newTotal = aProducts.reduce(
              (sum, p) => sum + Number(p.quantity || 0),
              0
            )

            auction.totalGoatsSupplied = newTotal
            await auction.save()
          }

          return res.status(200).json(serializeProduct(product))
        }

        // No decrementBy – just do a normal partial update
        const updated = await Product.findByIdAndUpdate(id, rest, {
          new: true,
          runValidators: true,
        })

        if (!updated) {
          return res.status(404).json({ error: 'Product not found' })
        }

        return res.status(200).json(serializeProduct(updated))
      } catch (err) {
        console.error('PATCH /api/products/[id] error:', err)
        return res.status(500).json({ error: 'Internal server error' })
      }
    }

    default: {
      res.setHeader('Allow', ['GET', 'PUT', 'DELETE', 'PATCH'])
      return res.status(405).json({ error: `Method ${method} Not Allowed` })
    }
  }
}
