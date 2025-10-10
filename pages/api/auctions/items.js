// pages/api/auctions/items.js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

function toObjectId(x) {
  try { return new mongoose.Types.ObjectId(x) } catch { return null }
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
    sold: !!p.sold,
    source: 'auction' // force-tag for the admin picker
  }
}

export default async function handler(req, res) {
  await dbConnect()
  const { auctionId, active } = req.query
  const now = new Date()

  // 1) Pick the auction: explicit id > active
  let auction = null
  if (auctionId) {
    auction = await Auction.findById(auctionId).lean()
  } else if (active) {
    auction = await Auction.findOne({
      isPublished: { $ne: false },
      $or: [
        { startTime: { $lte: now }, endTime: { $gte: now } }, // live
        { startTime: { $gte: now } }                          // next upcoming
      ]
    }).sort({ startTime: 1 }).lean()
  }

  if (!auction) {
    return res.status(200).json({ items: [], note: 'No active/selected auction' })
  }

  // 2) If auction has specific items, use them (ignore product.source)
  let products = []
  const ids = Array.isArray(auction.items) ? auction.items.map(toObjectId).filter(Boolean) : []
  if (ids.length) {
    products = await Product.find({ _id: { $in: ids }, sold: { $ne: true }, archived: { $ne: true } }).lean()
    return res.status(200).json({ auctionId: auction._id, items: products.map(strip) })
  }

  // 3) Linked-to-catalog auctions: pull goats from the marketplace
  //    🔧 Tune this filter to your schema (category/tag/collection)
  products = await Product.find({
    sold: { $ne: true },
    archived: { $ne: true },
    // Example optional filters if you have them:
    // category: 'Goats',
    // type: 'goat',
    // visibility: 'public',
  })
  .sort({ createdAt: -1 })
  .limit(200)
  .lean()

  return res.status(200).json({ auctionId: auction._id, items: products.map(strip) })
}
