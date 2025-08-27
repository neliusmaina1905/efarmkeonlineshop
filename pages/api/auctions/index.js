// pages/api/auctions/index.js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'

export default async function handler(req, res) {
  await dbConnect()
  const { method, query } = req

  if (method === 'GET') {
    try {
      const filter = {}
      if (query.upcoming === 'true') {
        filter.startTime = { $gte: new Date() }
      }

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
        // NOTE: we intentionally ignore incoming `items` to keep auctions independent
      } = req.body || {}

      // Basic validation
      if (!title)        return res.status(400).json({ error: 'title is required' })
      if (!startTime)    return res.status(400).json({ error: 'startTime is required' })
      if (!endTime)      return res.status(400).json({ error: 'endTime is required' })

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
        items: [] // <-- start empty to keep Auctions independent from catalog goats
      })

      return res.status(201).json({ _id: a._id.toString() })
    } catch (err) {
      console.error('POST /api/auctions error:', err)
      // Surface simple validation messages from Mongoose if present
      return res.status(500).json({ error: err?.message || 'Server error' })
    }
  }

  res.setHeader('Allow', ['GET', 'POST'])
  return res.status(405).json({ error: `Method ${method} Not Allowed` })
}
