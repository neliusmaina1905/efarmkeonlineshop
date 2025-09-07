// pages/api/auctions/[id]/items.js
import dbConnect from '../../../../lib/mongodb'
import Auction from '../../../../models/Auction'
import Product from '../../../../models/Product'
import mongoose from 'mongoose'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../auth/[...nextauth]'

const isId = mongoose.isValidObjectId

export default async function handler(req, res) {
  const { id } = req.query
  if (!isId(id)) return res.status(400).json({ error: 'Invalid auction id' })

  const bypass = process.env.ADMIN_BYPASS === 'true'
  if (!bypass) {
    const session = await getServerSession(req, res, authOptions)
    if (!session || session.user?.role !== 'admin') {
      return res.status(401).json({ error: 'Unauthorized' })
    }
  }

  await dbConnect()

  // ---------- READ: list items in this auction ----------
  if (req.method === 'GET') {
    try {
      const auction = await Auction.findById(id)
        .populate({
          path: 'items',
          model: Product,
          select:
            'name price quantity gender ageRange images video description reservedUntil sold source',
        })
        .lean()

      if (!auction) return res.status(404).json({ error: 'Auction not found' })

      const now = Date.now()
      const items = (auction.items || [])
        .filter(p => !p?.sold && (!p?.reservedUntil || new Date(p.reservedUntil).getTime() <= now))
        .map(p => ({
          _id: p._id.toString(),
          name: p.name,
          price: p.price,
          quantity: p.quantity,
          gender: p.gender || '',
          ageRange: p.ageRange || '',
          images: p.images || [],
          ...(p.video ? { video: p.video } : {}),
          source: p.source || 'auction',
          sold: !!p.sold,
        }))

      return res.status(200).json({ items })
    } catch (err) {
      console.error('GET /api/auctions/[id]/items error:', err)
      return res.status(500).json({ error: 'Server error' })
    }
  }

  // ---------- CREATE: add an item to this auction ----------
  if (req.method === 'POST') {
    try {
      const {
        name, price, quantity, gender, ageRange,
        description = '', images = [], video
      } = req.body || {}

      if (!name || typeof name !== 'string')
        return res.status(400).json({ error: 'name is required' })
      if (price == null || isNaN(Number(price)))
        return res.status(400).json({ error: 'price must be a number' })
      if (quantity == null || isNaN(Number(quantity)))
        return res.status(400).json({ error: 'quantity must be a number' })
      if (!['Buck', 'Doe'].includes(gender))
        return res.status(400).json({ error: 'gender must be Buck or Doe' })
      if (!ageRange)
        return res.status(400).json({ error: 'ageRange is required' })
      if (!Array.isArray(images))
        return res.status(400).json({ error: 'images must be an array of URLs' })

      const auction = await Auction.findById(id)
      if (!auction) return res.status(404).json({ error: 'Auction not found' })

      const product = await Product.create({
        name,
        description,
        price: Number(price),
        quantity: Number(quantity),
        gender,
        ageRange,
        images,
        ...(video ? { video } : {}),
        source: 'auction',
      })

      await Auction.updateOne({ _id: id }, { $addToSet: { items: product._id } })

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
          sold: !!product.sold,
          source: 'auction',
        },
      })
    } catch (err) {
      console.error('POST /api/auctions/[id]/items error:', err)
      return res.status(500).json({ error: 'Server error' })
    }
  }

  // ---------- DELETE: detach/remove an item ----------
  if (req.method === 'DELETE') {
    try {
      const { productId, hardDelete = false } = req.body || {}
      if (!productId || !isId(productId)) {
        return res.status(400).json({ error: 'Missing or invalid productId' })
      }

      await Auction.updateOne(
        { _id: id },
        { $pull: { items: new mongoose.Types.ObjectId(productId) } }
      )

      if (hardDelete) {
        await Product.deleteOne({ _id: productId, source: 'auction' })
      }

      return res.status(200).json({ ok: true })
    } catch (err) {
      console.error('DELETE /api/auctions/[id]/items error:', err)
      return res.status(500).json({ error: 'Server error' })
    }
  }

  res.setHeader('Allow', ['GET', 'POST', 'DELETE'])
  return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
}
