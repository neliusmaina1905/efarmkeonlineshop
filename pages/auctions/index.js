// pages/auctions/index.js
import Head from 'next/head'
import Link from 'next/link'
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'
import Product from '../../models/Product'

export default function AuctionList({ auctions }) {
  return (
    <>
      <Head>
        <title>Auctions • EfarmerKE</title>
      </Head>
      <main className="container py-4">
        <div className="d-flex justify-content-between mb-3">
          <Link href="/products" className="btn btn-success">
            ← Go to Market
          </Link>
        </div>

        <h2>Upcoming Auctions</h2>
        <div className="row">
          {auctions.length === 0 && <p>No upcoming auctions.</p>}

          {auctions.map((a) => (
            <div key={a._id} className="col-md-4 mb-4">
              <div className="card h-100">
                <div className="card-body d-flex flex-column">
                  <h5 className="card-title">
                    {a.title || 'Untitled Auction'}
                  </h5>

                  <p>
                    <strong>Location:</strong> {a.location || 'TBA'}
                    <br />
                    <strong>Starts:</strong>{' '}
                    {a.startTime
                      ? new Date(a.startTime).toLocaleString()
                      : 'TBA'}
                    <br />
                    <strong>Available goats:</strong>{' '}
                    {a.totalAvailableGoats}
                  </p>

                  <div className="mt-auto">
                    <Link
                      href={`/auctions/${a._id}`}
                      className="btn btn-primary w-100"
                    >
                      View
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </>
  )
}

// ✅ Server-side every request (no stale cache)
export async function getServerSideProps() {
  await dbConnect()
  const now = new Date()

  // 1) Get all published + upcoming / running auctions (including items)
  const docs = await Auction.find({
    isPublished: { $ne: false },
    $or: [{ startTime: { $gte: now } }, { endTime: { $gte: now } }],
  })
    .select('title location startTime items')
    .sort({ startTime: 1 })
    .lean()

  if (!docs.length) {
    return { props: { auctions: [] } }
  }

  // 2) Build a mapping productId -> auctionId from auction.items
  const productIdToAuctionId = new Map()
  const productIds = []

  for (const a of docs) {
    const aIdStr = a._id.toString()
    const itemIds = Array.isArray(a.items) ? a.items : []
    for (const pid of itemIds) {
      const pidStr = pid.toString()
      productIds.push(pidStr)
      productIdToAuctionId.set(pidStr, aIdStr)
    }
  }

  // 3) Load those products and sum quantities per auction
  const totalsMap = new Map()

  if (productIds.length) {
    const products = await Product.find({
      _id: { $in: productIds },
      sold: { $ne: true },
    })
      .select('quantity')
      .lean()

    for (const p of products) {
      const pidStr = p._id.toString()
      const auctionId = productIdToAuctionId.get(pidStr)
      if (!auctionId) continue

      const q =
        typeof p.quantity === 'number' && Number.isFinite(p.quantity)
          ? p.quantity
          : 1

      const prev = totalsMap.get(auctionId) || 0
      totalsMap.set(auctionId, prev + q)
    }
  }

  // 4) Build props array
  const auctions = docs.map((a) => {
    const aIdStr = a._id.toString()
    const totalAvailableGoats = totalsMap.get(aIdStr) || 0

    return {
      _id: aIdStr,
      title: a.title ?? '',
      location: a.location ?? '',
      startTime: a.startTime?.toISOString?.() ?? null,
      totalAvailableGoats,
    }
  })

  return { props: { auctions } }
}
