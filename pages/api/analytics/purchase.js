// pages/api/analytics/purchase.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  try {
    await dbConnect()

    await Analytics.updateOne(
      {}, // match the single analytics doc
      { $inc: { purchases: 1 } },
      {
        upsert: true,
        setDefaultsOnInsert: true, // pick up your schema defaults on first insert
      }
    )

    return res.status(204).end()
  } catch (err) {
    console.error('Purchase API error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
