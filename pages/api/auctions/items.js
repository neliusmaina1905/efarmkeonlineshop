// pages/api/auctions/items.js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'

export default async function handler(req, res) {
  try {
    await dbConnect()
    const now = new Date()

    // Find the CURRENT or NEXT upcoming auction
    const auction = await Auction.findOne({
      $or: [
        { startTime: { $lte: now }, endTime: { $gte: now } }, // currently active
        { startTime: { $gte: now } }                           // next upcoming
      ],
      isPublished: { $ne: false }
    })
      .sort({ startTime: 1 })
      .lean()

    if (!auction) {
      return res.status(200).json({ items: [], note: 'No active auctions found' })
    }

    // Fetch goats linked to this auction
    let products = []
    if (auction.items?.length) {
      products = await Product.find({
        _id: { $in: auction.items },
        sold: { $ne: true },
      }).lean()
    } else {
      // fallback: any product explicitly marked as auction
      products = await Product.find({
        source: 'auction',
        sold: { $ne: true },
      }).lean()
    }

    // Format for frontend
    const items = products.map((p) => ({
      _id: p._id.toString(),
      name: p.name || p.title || 'Goat',
      price: Number(p.price || 0),
      quantity: p.quantity || 0,
      gender: p.gender || '',
      ageRange: p.ageRange || '',
      images: p.images || [],
      source: 'auction',
    }))

    return res.status(200).json({ auctionId: auction._id, items })
  } catch (err) {
    console.error('Error fetching auction items:', err)
    return res.status(500).json({ items: [] })
  }
}
