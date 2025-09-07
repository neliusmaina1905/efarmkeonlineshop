// pages/api/auctions/index.js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'

export default async function handler(req, res) {
  await dbConnect()
  const { method, query } = req

  if (method === 'GET') {
    try {
      const filter = {}
      if (query.upcoming === 'true') {
        filter.startTime = { $gte: new Date() }
      }

      // NEW: items mode — return goats in auctions instead of just auctions
      const wantItems =
        query.items === 'true' || query.items === '1' || query.with === 'items'

      if (!wantItems) {
        const all = await Auction.find(filter).sort({ startTime: 1 }).lean()
        return res.status(200).json(
          all.map(a => ({
            _id:       a._id.toString(),
            title:     a.title ?? '',
            location:  a.location ?? '',
            startTime: a.startTime instanceof Date ? a.startTime.toISOString() : null,
            endTime:   a.endTime   instanceof Date ? a.endTime.toISOString()   : null,
          }))
        )
      }

      // Populate auction items and flatten them
      const auctions = await Auction.find(filter)
        .populate({
          path: 'items',
          model: Product,
          select:
            'name price quantity gender ageRange images video reservedUntil sold source',
        })
        .sort({ startTime: 1 })
        .lean()

      const now = Date.now()
      const items = []
      for (const a of auctions) {
        for (const p of a.items || []) {
          // only show available auction products
          if (p.source !== 'auction') continue
          if (p.sold) continue
          if (p.reservedUntil && new Date(p.reservedUntil).getTime() > now) continue

          items.push({
            _id: p._id.toString(),
            name: p.name,
            price: p.price,
            quantity: p.quantity,
            gender: p.gender || '',
            ageRange: p.ageRange || '',
            images: p.images || [],
            ...(p.video ? { video: p.video } : {}),
            source: 'auction',
            auctionId: a._id.toString(),
            auctionTitle: a.title || a.name || '',
          })
        }
      }

      return res.status(200).json({ items })
    } catch (err) {
      console.error('GET /api/auctions error:', err)
      return res.status(500).json({ error: 'Server error' })
    }
  }

  if (method === 'POST') {
    try {
      const {
        title,
        description = '',
        location = '',
        startTime,
        endTime,
        reservePrice
      } = req.body || {}

      if (!title)     return res.status(400).json({ error: 'title is required' })
      if (!startTime) return res.status(400).json({ error: 'startTime is required' })
      if (!endTime)   return res.status(400).json({ error: 'endTime is required' })

      const start = new Date(startTime)
      const end   = new Date(endTime)
      if (isNaN(start.getTime())) return res.status(400).json({ error: 'startTime is invalid' })
      if (isNaN(end.getTime()))   return res.status(400).json({ error: 'endTime is invalid' })
      if (end <= start)           return res.status(400).json({ error: 'endTime must be after startTime' })

      const a = await Auction.create({
        title,
        description,
        location,
        startTime: start,
        endTime: end,
        reservePrice: reservePrice != null ? Number(reservePrice) : undefined,
        items: [] // auction starts empty
      })

      return res.status(201).json({ _id: a._id.toString() })
    } catch (err) {
      console.error('POST /api/auctions error:', err)
      return res.status(500).json({ error: err?.message || 'Server error' })
    }
  }

  res.setHeader('Allow', ['GET', 'POST'])
  return res.status(405).json({ error: `Method ${method} Not Allowed` })
}
