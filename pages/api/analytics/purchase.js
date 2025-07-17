// pages/api/analytics/purchase.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()

  // Optionally you can read orderId/amount from req.body:
  // const { orderId, amount } = req.body

  await dbConnect()
  await Analytics.updateOne(
    {},
    { $inc: { purchases: 1 } },
    { upsert: true }
  )
  return res.status(204).end()
}
