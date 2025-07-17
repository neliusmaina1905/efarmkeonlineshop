// pages/api/analytics/funnel.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end('Method Not Allowed')
  }

  await dbConnect()
  let doc = await Analytics.findOne({})
  if (!doc) doc = await Analytics.create({})

  const { visits, addToCart, checkouts, purchases } = doc
  return res.status(200).json({ visits, addToCart, checkouts, purchases })
}
