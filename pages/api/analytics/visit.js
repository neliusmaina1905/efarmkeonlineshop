// pages/api/analytics/visit.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  await dbConnect()

  if (req.method === 'POST') {
    // bump visits
    await Analytics.updateOne(
      {},
      { $inc: { visits: 1 } },
      { upsert: true, setDefaultsOnInsert: true }
    )
    return res.status(204).end()
  }

  if (req.method === 'GET') {
    // read current counts (seeding happens via schema defaults on first upsert)
    const doc = await Analytics.findOne({})
    return res.status(200).json({ visits: doc?.visits ?? 10000 })
  }

  res.setHeader('Allow', ['GET','POST'])
  res.status(405).end('Method Not Allowed')
}
