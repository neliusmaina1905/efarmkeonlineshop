// pages/api/analytics/funnel.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end('Method Not Allowed')
  }

  await dbConnect()

  // Find the single Analytics doc (create it if missing)
  const doc = await Analytics.findOneAndUpdate(
    {},
    {},            // no update
    { upsert: true, new: true } 
  )

  // Destructure counts, with your initial fallbacks
  const {
    visits    = 10000,
    addToCart =  6000,
    checkouts =  4000,
    purchases =  4200
  } = doc

  return res.status(200).json({ visits, addToCart, checkouts, purchases })
}
