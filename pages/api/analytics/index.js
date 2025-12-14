// pages/api/analytics/index.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

const SEED = {
  visits: 10000,
  addToCart: 6000,
  checkouts: 4000,
  purchases: 4200, // note: funnel.js used 4200 as fallback
}

function normalizeEventName(raw) {
  const e = String(raw || '').trim().toLowerCase()

  // Accept multiple aliases safely
  if (e === 'visit' || e === 'visits') return 'visits'
  if (e === 'addtocart' || e === 'add_to_cart' || e === 'add-to-cart') return 'addToCart'
  if (e === 'checkout' || e === 'checkouts') return 'checkouts'
  if (e === 'purchase' || e === 'purchases') return 'purchases'

  return null
}

export default async function handler(req, res) {
  await dbConnect()

  // -------------------------
  // GET: return funnel counts
  // -------------------------
  if (req.method === 'GET') {
    try {
      // Ensure single doc exists (no changes, just upsert)
      const doc = await Analytics.findOneAndUpdate(
        {},
        {
          $setOnInsert: SEED,
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean()

      return res.status(200).json({
        visits: doc?.visits ?? SEED.visits,
        addToCart: doc?.addToCart ?? SEED.addToCart,
        checkouts: doc?.checkouts ?? SEED.checkouts,
        purchases: doc?.purchases ?? SEED.purchases,
      })
    } catch (err) {
      console.error('GET /api/analytics error:', err)
      return res.status(500).json({ error: 'Internal server error' })
    }
  }

  // -------------------------
  // POST: track a funnel event
  // -------------------------
  if (req.method === 'POST') {
    try {
      // You can send either { event: "visit" } or { type: "visit" }
      const event = normalizeEventName(req.body?.event ?? req.body?.type)

      if (!event) {
        return res.status(400).json({
          error: 'Invalid event. Use: visit, addToCart, checkout, purchase',
        })
      }

      // Always seed on first insert, then increment the right metric
      await Analytics.updateOne(
        {},
        {
          $setOnInsert: SEED,
          $inc: { [event]: 1 },
        },
        { upsert: true, setDefaultsOnInsert: true }
      )

      return res.status(204).end()
    } catch (err) {
      console.error('POST /api/analytics error:', err)
      return res.status(500).json({ error: 'Internal server error' })
    }
  }

  res.setHeader('Allow', ['GET', 'POST'])
  return res.status(405).end('Method Not Allowed')
}
