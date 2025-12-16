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
    typeof p.quantity === 'number' && Number.isFinite(p.quantity)
      ? p.quantity
      : typeof p.stock === 'number' && Number.isFinite(p.stock)
      ? p.stock
      : typeof p.available === 'number' && Number.isFinite(p.available)
      ? p.available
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
    reserveEnabled: !!p.reserveEnabled, // ✅ exposed to frontend
    auction: p.auction || null,
    source: 'auction',
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    await dbConnect()

    const { auctionId, active } = req.query
    const now = Date.now()

    // 1️⃣ Resolve auction
    let auction = null

    if (auctionId) {
      if (!mongoose.isValidObjectId(auctionId)) {
        return res.status(400).json({ error: 'Invalid auction id' })
      }
      auction = await Auction.findById(auctionId).lean()
    } else if (active) {
      auction = await Auction.findOne({ isPublished: { $ne: false } })
        .sort({ startTime: 1 })
        .lean()
    } else {
      auction = await Auction.findOne({ isPublished: { $ne: false } })
        .sort({ startTime: 1 })
        .lean()
    }

    if (!auction) {
      return res.status(200).json({
        auctionId: null,
        items: [],
        note: 'No published auction found',
      })
    }

    // 2️⃣ Build product query
    const ids = Array.isArray(auction.items)
      ? auction.items.map(toObjectId).filter(Boolean)
      : []

    const baseMatch = {
      auction: auction._id,
      source: 'auction',
      sold: { $ne: true },
      archived: { $ne: true },
      photoOnly: { $ne: true },
    }

    let products = []

    if (ids.length) {
      products = await Product.find({
        ...baseMatch,
        _id: { $in: ids },
      })
        .select(
          'name price quantity gender ageRange images photos reservedUntil sold source stock available reserveEnabled auction'
        )
        .lean()
    } else {
      products = await Product.find(baseMatch)
        .select(
          'name price quantity gender ageRange images photos reservedUntil sold source stock available reserveEnabled auction'
        )
        .sort({ createdAt: -1 })
        .limit(200)
        .lean()
    }

    // 3️⃣ Hide reserved / sold / zero-qty items
    const usable = products.filter((p) => {
      const holdUntil = p.reservedUntil
        ? new Date(p.reservedUntil).getTime()
        : 0

      const notHeld = !holdUntil || holdUntil <= now

      const qty =
        typeof p.quantity === 'number' && Number.isFinite(p.quantity)
          ? p.quantity
          : typeof p.stock === 'number' && Number.isFinite(p.stock)
          ? p.stock
          : typeof p.available === 'number' && Number.isFinite(p.available)
          ? p.available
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
