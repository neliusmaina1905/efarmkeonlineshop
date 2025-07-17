// pages/api/analytics/funnel.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).end('Method Not Allowed')
  }

  try {
    await dbConnect()

    // fetch the one-and-only doc
    let doc = await Analytics.findOne({})

    // if it doesn’t exist yet, create it (this applies your schema defaults)
    if (!doc) doc = await Analytics.create({})

    const { visits, addToCart, checkouts, purchases } = doc
    return res.status(200).json({ visits, addToCart, checkouts, purchases })

  } catch (err) {
    console.error('Funnel API error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
