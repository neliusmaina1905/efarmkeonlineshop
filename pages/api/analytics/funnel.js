// pages/api/analytics/funnel.js

// starting numbers from your chart:
// Visits: 10000
// Add to Cart:  6000
// Checkouts:    4000
// Purchases:    4200
let visits    = 10000
let addToCart =  6000
let checkouts =  4000
let purchases =  4200

export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end('Method Not Allowed')
  }

  // TODO: replace these stubs with real, live-tracking queries as your analytics grow
  return res.status(200).json({
    visits,
    addToCart,
    checkouts,
    purchases
  })
}
