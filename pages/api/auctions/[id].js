// pages/api/auctions/[id].js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  const { method, query: { id } } = req

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid auction ID' })
  }

  await dbConnect()

  if (method === 'GET') {
    const a = await Auction.findById(id).lean()
    if (!a) return res.status(404).end()
    return res.json({
      _id:          a._id.toString(),
      title:        a.title,
      description:  a.description ?? null,
      location:     a.location ?? null,
      startTime:    a.startTime?.toISOString?.() ?? null,
      endTime:      a.endTime?.toISOString?.() ?? null,
      reservePrice: a.reservePrice ?? null,
      items:        Array.isArray(a.items) ? a.items.map(x => x.toString()) : [],
      isActive:     a.isActive ?? false,
    })
  }

  if (method === 'PUT') {
    const update = { ...req.body }
    if (update.startTime) update.startTime = new Date(update.startTime)
    if (update.endTime)   update.endTime   = new Date(update.endTime)
    if (Array.isArray(update.items)) {
      update.items = update.items
        .filter(mongoose.isValidObjectId)
        .map(x => new mongoose.Types.ObjectId(x))
    }

    const a = await Auction.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true,
    }).lean()

    if (!a) return res.status(404).end()
    return res.status(200).json({ _id: a._id.toString() })
  }

  /**
   * Attach an existing Product (goat) to this auction.
   * Body: { productId: string }
   * Returns: { ok, auctionId, product } where product is a minimal object
   *          you can push into the UI immediately.
   */
  if (method === 'POST') {
    try {
      const { productId } = req.body || {}
      if (!productId || !mongoose.isValidObjectId(productId)) {
        return res.status(400).json({ error: 'Missing or invalid productId' })
      }

      const auction = await Auction.findById(id)
      if (!auction) return res.status(404).json({ error: 'Auction not found' })

      const product = await Product.findById(productId).lean()
      if (!product) return res.status(404).json({ error: 'Product not found' })

      await Auction.updateOne(
        { _id: id },
        { $addToSet: { items: product._id } }
      )

      // Return a minimal product payload for instant UI update
      return res.status(200).json({
        ok: true,
        auctionId: id,
        product: {
          _id:      product._id.toString(),
          name:     product.name,
          price:    product.price,
          quantity: product.quantity ?? null,
          gender:   product.gender ?? null,
          images:   product.images ?? [],
        }
      })
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: 'Server error' })
    }
  }

  if (method === 'DELETE') {
    await Auction.findByIdAndDelete(id)
    return res.status(204).end()
  }

  res.setHeader('Allow', ['GET', 'PUT', 'POST', 'DELETE'])
  res.status(405).end(`Method ${method} Not Allowed`)
}
