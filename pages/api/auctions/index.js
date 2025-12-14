// pages/api/auctions/index.js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'

export default async function handler(req, res) {
  await dbConnect()
  const { method, query } = req

  if (method === 'GET') {
    try {
      // ✅ caching (tune as you like)
      // auctions + items can be cached briefly because they don’t change every second
      res.setHeader(
        'Cache-Control',
        'public, s-maxage=10, stale-while-revalidate=30'
      )

      const filter = {}
      const nowDate = new Date()

      // upcoming filter (you can expand to include running auctions too)
      if (query.upcoming === 'true') {
        filter.startTime = { $gte: nowDate }
      }

      // ✅ items mode flag
      const wantItems =
        query.items === 'true' || query.items === '1' || query.with === 'items'

      // ✅ pagination (for items mode)
      const page = Math.max(1, Number(query.page || 1))
      const limit = Math.min(50, Math.max(10, Number(query.limit || 24)))
      const skip = (page - 1) * limit

      // ============================
      // MODE A: auctions list
      // ============================
      if (!wantItems) {
        const auctions = await Auction.find(filter)
          .select('_id title location startTime endTime')
          .sort({ startTime: 1 })
          .lean()

        // ✅ ALWAYS return an object (consistent shape)
        return res.status(200).json({
          auctions: auctions.map((a) => ({
            _id: a._id.toString(),
            title: a.title ?? '',
            location: a.location ?? '',
            startTime: a.startTime instanceof Date ? a.startTime.toISOString() : null,
            endTime: a.endTime instanceof Date ? a.endTime.toISOString() : null,
          })),
          items: [],
          page: 1,
          limit: auctions.length,
          total: auctions.length,
          totalPages: 1,
        })
      }

      // ============================
      // MODE B: items list (auction goats)
      // ============================

      // 1) get auctions and only pull item IDs (no populate yet)
      const auctions = await Auction.find(filter)
        .select('_id title items')
        .sort({ startTime: 1 })
        .lean()

      if (!auctions.length) {
        return res.status(200).json({
          auctions: [],
          items: [],
          page,
          limit,
          total: 0,
          totalPages: 1,
        })
      }

      // 2) build productIds + map productId -> auction info
      const productIdsSet = new Set()
      const productMeta = new Map() // pid -> { auctionId, auctionTitle }

      for (const a of auctions) {
        const aId = a._id.toString()
        const aTitle = a.title || a.name || ''
        const ids = Array.isArray(a.items) ? a.items : []

        for (const pid of ids) {
          const pidStr = pid.toString()
          productIdsSet.add(pidStr)
          productMeta.set(pidStr, { auctionId: aId, auctionTitle: aTitle })
        }
      }

      const productIds = Array.from(productIdsSet)
      if (!productIds.length) {
        return res.status(200).json({
          auctions: [],
          items: [],
          page,
          limit,
          total: 0,
          totalPages: 1,
        })
      }

      // 3) query products directly (faster than populate for large lists)
      const now = Date.now()

      // count first for pagination
      const baseFilter = {
        _id: { $in: productIds },
        source: 'auction',
        sold: { $ne: true },
      }

      const [total, products] = await Promise.all([
        Product.countDocuments(baseFilter),
        Product.find(baseFilter)
          .select('_id name price quantity gender ageRange images video reservedUntil sold source')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
      ])

      const items = []
      for (const p of products) {
        // reservedUntil filter
        if (p.reservedUntil && new Date(p.reservedUntil).getTime() > now) continue

        const pidStr = p._id.toString()
        const meta = productMeta.get(pidStr)

        items.push({
          _id: pidStr,
          name: p.name,
          price: p.price,
          quantity: p.quantity,
          gender: p.gender || '',
          ageRange: p.ageRange || '',
          images: Array.isArray(p.images) ? p.images : [],
          ...(p.video ? { video: p.video } : {}),
          source: 'auction',
          auctionId: meta?.auctionId || null,
          auctionTitle: meta?.auctionTitle || '',
        })
      }

      return res.status(200).json({
        auctions: auctions.map((a) => ({
          _id: a._id.toString(),
          title: a.title ?? '',
        })),
        items,
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      })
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
        reservePrice,
      } = req.body || {}

      if (!title) return res.status(400).json({ error: 'title is required' })
      if (!startTime) return res.status(400).json({ error: 'startTime is required' })
      if (!endTime) return res.status(400).json({ error: 'endTime is required' })

      const start = new Date(startTime)
      const end = new Date(endTime)

      if (isNaN(start.getTime())) return res.status(400).json({ error: 'startTime is invalid' })
      if (isNaN(end.getTime())) return res.status(400).json({ error: 'endTime is invalid' })
      if (end <= start) return res.status(400).json({ error: 'endTime must be after startTime' })

      const a = await Auction.create({
        title,
        description,
        location,
        startTime: start,
        endTime: end,
        reservePrice: reservePrice != null ? Number(reservePrice) : undefined,
        items: [],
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
