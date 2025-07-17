// pages/api/analytics/visit.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end()
  }
  await dbConnect()
  await Analytics.updateOne({}, { $inc: { visits: 1 } }, { upsert: true })
  return res.status(204).end()
}
