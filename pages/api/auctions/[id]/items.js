// pages/api/auctions/[id]/items.js
import dbConnect from '../../../../lib/mongodb'
import Auction from '../../../../models/Auction'
import Product from '../../../../models/Product'
import mongoose from 'mongoose'

function isValidObjectId(v) {
  return mongoose.isValidObjectId(v)
}

// Simple admin gate. Replace with your real auth (e.g., NextAuth/JWT).
function requireAdmin(req, res) {
  const token = req.headers['x-admin-token']
  if (!token || token !== process.env.ADMIN_TOKEN) {
    res.status(401).json({ error: 'Unauthorized' })
    return false
  }
  return true
}

export default async function handler(req, res) {
  const { id } = req.query

  if (!isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid auction id' })
  }

  await dbConnect()

  if (req.method === 'POST') {
    if (!requireAdmin(req, res)) return

    try {
      const {
        name,
        price,
        quantity,
        gender,
        ageRange,
        description = '',
        images = [],  // URLs returned by /api/upload
        video
      } = req.body || {}

      // Validate inputs
      if (!name || typeof name !== 'string') {
        return res.status(400).json({ error: 'name is required' })
      }
      if (price == null || isNaN(Number(price))) {
        return res.status(400).json({ error: 'price must be a number' })
      }
      if (quantity == null || isNaN(Number(quantity))) {
        return res.status(400).json({ error: 'quantity must be a number' })
      }
      if (!['Buck', 'Doe'].includes(gender)) {
        return res.status(400).json({ error: 'gender must be Buck or Doe' })
      }
      if (!ageRange) {
        return res.status(400).json({ error: 'ageRange is required' })
      }
      if (!Array.isArray(images)) {
        return res.status(400).json({ error: 'images must be an array of URLs' })
      }

      const auction = await Auction.findById(id)
      if (!auction) return res.status(404).json({ error: 'Auction not found' })

      // Create auction-scoped product (kept separate from catalog)
      const product = await Product.create({
        name,
        description,
        price: Number(price),
        quantity: Number(quantity),
        gender,
        ageRange,
        images,
        ...(video ? { video } : {}),
        source: 'auction', // <— key to keep inventories independent
      })

      // Attach to the auction (dedupe-safe)
      await Auction.updateOne(
        { _id: id },
        { $addToSet: { items: product._id } }
      )

      return res.status(201).json({
        ok: true,
        auctionId: id,
        product: {
          _id: product._id.toString(),
          name: product.name,
          price: product.price,
          quantity: product.quantity,
          gender: product.gender,
          ageRange: product.ageRange,
          images: product.images || [],
          ...(product.video ? { video: product.video } : {}),
        },
      })
    } catch (err) {
      console.error('POST /api/auctions/[id]/items error:', err)
      return res.status(500).json({ error: 'Server error' })
    }
  }

  if (req.method === 'DELETE') {
    if (!requireAdmin(req, res)) return

    try {
      const { productId } = req.body || {}
      if (!productId || !isValidObjectId(productId)) {
        return res.status(400).json({ error: 'Missing or invalid productId' })
      }

      // Detach from auction
      await Auction.updateOne(
        { _id: id },
        { $pull: { items: new mongoose.Types.ObjectId(productId) } }
      )

      // NOTE: we do NOT delete the Product document here; this only unlinks it
      return res.status(200).json({ ok: true })
    } catch (err) {
      console.error('DELETE /api/auctions/[id]/items error:', err)
      return res.status(500).json({ error: 'Server error' })
    }
  }

  res.setHeader('Allow', ['POST', 'DELETE'])
  return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
}
