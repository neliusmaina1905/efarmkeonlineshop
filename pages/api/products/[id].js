// pages/api/products/[id].js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
import Auction from '../../../models/Auction'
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
    // --------------------------------------------------
    // READ
    // --------------------------------------------------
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
          sold,    // allow toggling archive/unarchive
          source,  // keep/update 'catalog' | 'auction'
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
          const dec        = Math.max(0, Number(decrementBy) || 0)

          // How many goats are actually being sold now
          const soldNow = Math.min(currentQty, dec)

          const newQty = Math.max(0, currentQty - soldNow)
          product.quantity = newQty

          // If quantity is now zero, flag as sold
          if (newQty <= 0) {
            product.sold = true
          }

          // Apply any other updates (if you ever pass them)
          Object.assign(product, rest)

          await product.save()

          // 🔁 RE-SYNC any auctions that reference this product.
          // Instead of $inc, we recompute totalGoatsSupplied from
          // the current (unsold) products in auction.items.
          const auctions = await Auction.find({ items: product._id })

          for (const auction of auctions) {
            const aProducts = await Product.find({
              _id:  { $in: auction.items },
              sold: { $ne: true },
            })

            const newTotal = aProducts.reduce(
              (sum, p) => sum + Number(p.quantity || 0),
              0
            )

            auction.totalGoatsSupplied = newTotal
            await auction.save()
          }

          return res.status(200).json(product)
        }

        // No decrementBy – just do a normal partial update
        const updated = await Product.findByIdAndUpdate(id, rest, {
          new: true,
        })

        if (!updated) {
          return res.status(404).json({ error: 'Product not found' })
        }

        return res.status(200).json(updated)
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
