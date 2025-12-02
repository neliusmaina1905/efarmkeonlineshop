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
                    {a.availableGoats ?? 0}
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

// ✅ Server-side on every request
export async function getServerSideProps() {
  await dbConnect()
  const now = new Date()

  // 1) Fetch upcoming / running auctions
  const auctionDocs = await Auction.find({
    isPublished: { $ne: false },
    $or: [{ startTime: { $gte: now } }, { endTime: { $gte: now } }],
  })
    .select('_id title location startTime totalGoatsSupplied')
    .sort({ startTime: 1 })
    .lean()

  const auctionIds = auctionDocs.map((a) => a._id)

  // 2) For those auctions, sum quantities of UNSOLD auction products
  let qtyByAuction = {}
  if (auctionIds.length > 0) {
    const groups = await Product.aggregate([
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
          totalQty: {
            $sum: {
              $ifNull: ['$quantity', 0],
            },
          },
        },
      },
    ])

    qtyByAuction = groups.reduce((acc, g) => {
      acc[String(g._id)] = g.totalQty
      return acc
    }, {})
  }

  // 3) Build props – prefer product-based count, fall back to totalGoatsSupplied
  const auctions = auctionDocs.map((a) => {
    const id = a._id.toString()
    const fromProducts = qtyByAuction[id] ?? 0
    const fromField = a.totalGoatsSupplied ?? 0

    const availableGoats =
      fromProducts > 0 ? fromProducts : fromField

    return {
      _id: id,
      title: a.title ?? '',
      location: a.location ?? '',
      startTime: a.startTime?.toISOString?.() ?? null,
      totalGoatsSupplied: fromField,
      availableGoats,
    }
  })

  return { props: { auctions } }
}
