// pages/api/analytics/visit.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()

  await dbConnect()

  await Analytics.updateOne(
    {},
    {
      // increment visits
      $inc: { visits: 1 },
      // on the very first insert, set all four to your hard‑coded seed
      $setOnInsert: {
        visits:    10000,
        addToCart: 6000,
        checkouts: 4000,
        purchases: 3800
      }
    },
    { upsert: true }
  )

  return res.status(204).end()
}
