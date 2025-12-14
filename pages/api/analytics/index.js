// pages/api/analytics/index.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

const ALLOWED = new Set(['visit', 'addToCart', 'checkout', 'purchase'])

export default async function handler(req, res) {
  try {
    await dbConnect()

    // ✅ Always fetch funnel stats
    if (req.method === 'GET') {
      const doc = await Analytics.findOneAndUpdate(
        {},
        {},
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean()

      return res.status(200).json({
        visits: doc?.visits ?? 0,
        addToCart: doc?.addToCart ?? 0,
        checkouts: doc?.checkouts ?? 0,
        purchases: doc?.purchases ?? 0,
      })
    }

    // ✅ Track events (single endpoint)
    if (req.method === 'POST') {
      const event = String(req.body?.event || '').trim()

      if (!ALLOWED.has(event)) {
        return res.status(400).json({
          error: 'Invalid event. Use: visit, addToCart, checkout, purchase',
        })
      }

      const inc = {
        visit: { visits: 1 },
        addToCart: { addToCart: 1 },
        checkout: { checkouts: 1 },
        purchase: { purchases: 1 },
      }[event]

      await Analytics.updateOne(
        {},
        { $inc: inc },
        { upsert: true, setDefaultsOnInsert: true }
      )

      return res.status(204).end()
    }

    res.setHeader('Allow', ['GET', 'POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (err) {
    console.error('Analytics API error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
