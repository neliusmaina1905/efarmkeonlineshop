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

  // 1) Get all published + upcoming / running auctions
  const docs = await Auction.find({
    isPublished: { $ne: false },
    $or: [{ startTime: { $gte: now } }, { endTime: { $gte: now } }],
  })
    .select('title location startTime') // no more totalGoatsSupplied
    .sort({ startTime: 1 })
    .lean()

  if (!docs.length) {
    return { props: { auctions: [] } }
  }

  const auctionIds = docs.map((a) => a._id)

  // 2) Sum quantity from all active auction products
  //    Source of truth = sum of Product.quantity for each auction
  const quantityTotals = await Product.aggregate([
    {
      $match: {
        auction: { $in: auctionIds },
        source: 'auction',
        sold: { $ne: true },
      },
    },
    {
      $group: {
        _id: '$auction',
        total: {
          $sum: {
            $cond: [
              { $ifNull: ['$quantity', false] }, // if quantity present, use it
              '$quantity',
              1, // fallback: treat as 1 goat
            ],
          },
        },
      },
    },
  ])

  // Map auctionId -> total quantity
  const totalsMap = new Map(
    quantityTotals.map((q) => [q._id.toString(), q.total])
  )

  // 3) Build props – use aggregated totals only
  const auctions = docs.map((a) => {
    const total = totalsMap.get(a._id.toString()) ?? 0

    return {
      _id: a._id.toString(),
      title: a.title ?? '',
      location: a.location ?? '',
      startTime: a.startTime?.toISOString?.() ?? null,
      totalAvailableGoats: total,
    }
  })

  return { props: { auctions } }
}
