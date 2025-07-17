// pages/api/analytics/addToCart.js
await Analytics.updateOne(
  {},
  {
    $inc: { addToCart: 1 },
    $setOnInsert: { visits:10000, addToCart:6000, checkouts:4000, purchases:3800 }
  },
  { upsert: true }
)
