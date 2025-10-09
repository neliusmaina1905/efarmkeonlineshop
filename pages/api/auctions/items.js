// pages/api/auctions/items.js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'

export default async function handler(req, res) {
  try {
    await dbConnect()
    const { auctionId, active } = req.query

    let auction
    if (auctionId) {
      auction = await Auction.findById(auctionId).lean()
      if (!auction) return res.status(404).json({ items: [] })
    } else if (active) {
      // pick the currently-running or next upcoming auction
      const now = new Date()
      auction = await Auction.findOne({
        $or: [{ startTime: { $gte: now } }, { endTime: { $gte: now } }, { endTime: { $exists: false } }],
        isPublished: { $ne: false }
      }).sort({ startTime: 1 }).lean()
      if (!auction) return res.status(200).json({ items: [] })
    } else {
      // fall back: return all auction-sourced products (if you store them that way)
      const any = await Product.find({ source: 'auction', sold: { $ne: true } }).lean()
      return res.status(200).json({ items: any.map(strip) })
    }

    // if your Auction.items is an array of Product ObjectIds
    const ids = Array.isArray(auction.items) ? auction.items : []
    const products = ids.length
      ? await Product.find({ _id: { $in: ids }, sold: { $ne: true } }).lean()
      : []

    return res.status(200).json({ items: products.map(strip) })
  } catch (e) {
    console.error('GET /api/auctions/items', e)
    return res.status(500).json({ items: [] })
  }
}

function strip(p) {
  return {
    _id: p._id,
    name: p.name || p.title || 'Goat',
    price: Number(p.price || 0),
    quantity: Number.isFinite(p.quantity) ? p.quantity
            : Number.isFinite(p.stock) ? p.stock
            : Number.isFinite(p.available) ? p.available : 0,
    images: p.images || p.photos || [],
    gender: p.gender || '',
    ageRange: p.ageRange || p.age || '',
    reservedUntil: p.reservedUntil || null,
    sold: !!p.sold,
    source: p.source || 'auction'
  }
}
