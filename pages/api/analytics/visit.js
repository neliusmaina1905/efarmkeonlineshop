// pages/api/analytics/visit.js
import dbConnect from '../../../lib/mongodb'
import Analytics from '../../../models/Analytics'

export default async function handler(req, res) {
  // only allow POST
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  // connect to Mongo
  await dbConnect()

  // upsert: on first insert seed all four fields, then always inc visits by 1
  await Analytics.updateOne(
    {}, // match any (we only ever keep one document)
    {
      // when this doc is first created, set each metric to your chosen seed
      $setOnInsert: {
        visits:    10000,
        addToCart: 6000,
        checkouts: 4000,
        purchases: 3800,
      },
      // on every call bump visits
      $inc: { visits: 1 }
    },
    {
      upsert: true,            // create doc if it doesn’t exist
      setDefaultsOnInsert: true // also apply schema defaults on insert
    }
  )

  // no content response
  return res.status(204).end()
}
