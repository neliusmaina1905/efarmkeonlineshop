// pages/api/analytics/addToCart.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()
  await dbConnect()
  await Analytics.updateOne(
    {},
    { $inc: { addToCart: 1 } },
    { upsert: true, setDefaultsOnInsert: true }
  )
  res.status(204).end()
}
