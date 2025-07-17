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
  if (!doc) {
    // If for some reason it wasn't created, force creation with defaults
    doc = await Analytics.create({})
  }
  return res.status(200).json({
    visits:    doc.visits,
    addToCart: doc.addToCart,
    checkouts: doc.checkouts,
    purchases: doc.purchases,
  })
}
