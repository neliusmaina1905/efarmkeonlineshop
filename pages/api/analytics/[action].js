// pages/api/analytics/[action].js

import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  await dbConnect()

  const { action } = req.query

  // ─── Increment “visits” ───────────────────────────────────────────────
  if (action === 'visit') {
    if (req.method !== 'POST') {
      res.setHeader('Allow', ['POST'])
      return res.status(405).end('Method Not Allowed')
    }
    await Analytics.updateOne(
      {},
      {
        $setOnInsert: {
          visits:    10000,
          addToCart: 6000,
          checkouts: 4000,
          purchases: 3800,
        },
        $inc: { visits: 1 }
      },
      {
        upsert: true,
        setDefaultsOnInsert: true
      }
    )
    return res.status(204).end()
  }

  // ─── Read the funnel ────────────────────────────────────────────────────
  if (action === 'funnel') {
    if (req.method !== 'GET') {
      res.setHeader('Allow', ['GET'])
      return res.status(405).end('Method Not Allowed')
    }
    let doc = await Analytics.findOne({})
    if (!doc) {
      doc = await Analytics.create({})
    }
    const { visits, addToCart, checkouts, purchases } = doc
    return res.status(200).json({ visits, addToCart, checkouts, purchases })
  }

  // ─── Anything else ─────────────────────────────────────────────────────
  return res.status(404).end('Not Found')
}
