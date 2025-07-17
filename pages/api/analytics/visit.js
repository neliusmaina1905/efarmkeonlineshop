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
      $setOnInsert: {
        visits:    10000,
        addToCart: 6000,
        checkouts: 4000,
        purchases: 3800,
      },
      $inc: { visits: 1 }
    },
    { upsert: true, setDefaultsOnInsert: true }
  )

  return res.status(204).end()
}
