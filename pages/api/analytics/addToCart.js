// pages/api/analytics/addToCart.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  try {
    // 1️⃣ connect
    await dbConnect()

    // 2️⃣ increment the counter (will use your schema defaults on first upsert)
    await Analytics.updateOne(
      {}, 
      { $inc: { addToCart: 1 } },
      { upsert: true, setDefaultsOnInsert: true }
    )

    // 3️⃣ no content
    return res.status(204).end()
  } catch (err) {
    console.error('addToCart API error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
