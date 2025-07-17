// pages/api/analytics/checkout.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  // Only allow POST
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  // Ensure DB connection
  await dbConnect()

  // Upsert with seeding and increment
  await Analytics.updateOne(
    {},

    {
      // On first-ever insert, seed all four metrics to your starting values
      $setOnInsert: {
        visits:    10000,
        addToCart: 6000,
        checkouts: 4000,
        purchases: 3800
      },

      // Then always bump the checkout count
      $inc: { checkouts: 1 }
    },

    {
      upsert: true,               // create if missing
      setDefaultsOnInsert: true   // also apply schema defaults if you ever change them
    }
  )

  // No content to return
  return res.status(204).end()
}
