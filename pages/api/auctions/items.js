// pages/api/auctions/items.js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

function toObjectId(x) {
  try {
    return new mongoose.Types.ObjectId(x)
  } catch {
    return null
  }
}

function strip(p) {
  const qty =
    Number.isFinite(p.quantity) ? p.quantity
    : Number.isFinite(p.stock) ? p.stock
    : Number.isFinite(p.available) ? p.available
    : 0

  return {
    _id: p._id,
    name: p.name || p.title || 'Goat',
    price: Number(p.price || 0),
    quantity: qty,
    images: p.images || p.photos || [],
    gender: p.gender || '',
    ageRange: p.ageRange || p.age || '',
    reservedUntil: p.reservedUntil || null,
    sold: !!p.sold,
    // force-tag for the admin picker so it knows these are auction goats
    source: 'auction',
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res
      .status(405)
      .json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    await dbConnect()

    const { auctionId, active } = req.query
    const now = Date.now()

    // 1) Pick the auction:
    //    - if auctionId is passed, use that
    //    - else if ?active=1, pick the first published auction with goats
    //    - else fall back to any published auction with goats
    let auction = null

    if (auctionId) {
      auction = await Auction.findById(auctionId).lean()
    } else if (active) {
      auction = await Auction.findOne({
        isPublished: { $ne: false },
        totalGoatsSupplied: { $gt: 0 },
      })
        .sort({ startTime: 1 })
        .lean()
    } else {
      auction = await Auction.findOne({
        isPublished: { $ne: false },
        totalGoatsSupplied: { $gt: 0 },
      })
        .sort({ startTime: 1 })
        .lean()
    }

    if (!auction) {
      return res.status(200).json({
        auctionId: null,
        items: [],
        note: 'No auction with goats found',
      })
    }

    // 2) If auction has explicit items, use those IDs…
    let products = []
    const ids = Array.isArray(auction.items)
      ? auction.items.map(toObjectId).filter(Boolean)
      : []

    if (ids.length) {
      products = await Product.find({
        _id: { $in: ids },
        sold: { $ne: true },
        archived: { $ne: true },
      })
        .select(
          'name price quantity gender ageRange images photos reservedUntil sold source stock available'
        )
        .lean()
    } else {
      // 3) …otherwise, treat as a linked “auction from catalog”
      products = await Product.find({
        source: 'auction',
        sold: { $ne: true },
        archived: { $ne: true },
      })
        .sort({ createdAt: -1 })
        .limit(200)
        .lean()
    }

    // 4) Filter out reserved / sold / zero-quantity
    const usable = products.filter((p) => {
      const holdUntil = p.reservedUntil
        ? new Date(p.reservedUntil).getTime()
        : 0
      const notHeld = !holdUntil || holdUntil <= now

      const qty =
        Number.isFinite(p.quantity) ? p.quantity
        : Number.isFinite(p.stock) ? p.stock
        : Number.isFinite(p.available) ? p.available
        : 0

      return qty > 0 && notHeld && !p.sold
    })

    return res.status(200).json({
      auctionId: auction._id.toString(),
      items: usable.map(strip),
    })
  } catch (err) {
    console.error('GET /api/auctions/items error:', err)
    return res.status(500).json({ error: 'Server error' })
  }
}
