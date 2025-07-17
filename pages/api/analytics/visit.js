// pages/api/analytics/visit.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  await dbConnect()

  await Analytics.updateOne(
    {},

    {
      // On first insert, seed all four metrics to your hard‑coded values:
      $setOnInsert: {
        visits:    10000,
        addToCart: 6000,
        checkouts: 4000,
        purchases: 3800
      },

      // Then increment visits by 1 every time this endpoint is hit
      $inc: { visits: 1 }
    },

    {
      upsert: true,            // Create if missing
      setDefaultsOnInsert: true // Ensure schema defaults also apply if you ever change them
    }
  )

  return res.status(204).end()
}
