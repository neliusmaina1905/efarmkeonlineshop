// pages/api/analytics/funnel.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end('Method Not Allowed')
  }

  try {
    await dbConnect()

    // Find the one-and-only analytics doc
    let doc = await Analytics.findOne({})

    // If it doesn’t exist yet, create it (will get your schema’s defaults: 10 000/6 000/4 000/3 800)
    if (!doc) {
      doc = await Analytics.create({})
    }

    // Pull out only the four values we care about
    const { visits, addToCart, checkouts, purchases } = doc

    return res.status(200).json({ visits, addToCart, checkouts, purchases })
  } catch (err) {
    console.error('Funnel API error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
