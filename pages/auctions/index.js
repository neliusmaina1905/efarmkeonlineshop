// pages/auctions/index.js
import Head from 'next/head'
import Link from 'next/link'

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
                  <h5 className="card-title">{a.title || 'Untitled Auction'}</h5>

                  <p>
                    <strong>Location:</strong> {a.location || 'TBA'}
                    <br />
                    <strong>Starts:</strong>{' '}
                    {a.startTime ? new Date(a.startTime).toLocaleString() : 'TBA'}
                    <br />
                    <strong>Available goats:</strong> {a.totalAvailableGoats}
                  </p>

                  <div className="mt-auto">
                    <Link href={`/auctions/${a._id}`} className="btn btn-primary w-100">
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

// ✅ ISR: cached + fast, refreshes in background
export async function getStaticProps() {
  const dbConnect = (await import('../../lib/mongodb')).default
  const Auction = (await import('../../models/Auction')).default
  const Product = (await import('../../models/Product')).default

  await dbConnect()
  const now = new Date()

  // 1) upcoming/running auctions
  const docs = await Auction.find({
    isPublished: { $ne: false },
    $or: [{ startTime: { $gte: now } }, { endTime: { $gte: now } }],
  })
    .select('title location startTime items')
    .sort({ startTime: 1 })
    .lean()

  if (!docs.length) {
    return { props: { auctions: [] }, revalidate: 30 }
  }

  // 2) map productId -> auctionId and collect unique ids
  const productIdToAuctionId = new Map()
  const productIdsSet = new Set()

  for (const a of docs) {
    const aIdStr = a._id.toString()
    const itemIds = Array.isArray(a.items) ? a.items : []
    for (const pid of itemIds) {
      const pidStr = pid.toString()
      productIdsSet.add(pidStr)
      productIdToAuctionId.set(pidStr, aIdStr)
    }
  }

  const productIds = Array.from(productIdsSet)

  // 3) sum quantities per auction
  const totalsMap = new Map()
  if (productIds.length) {
    const products = await Product.find({
      _id: { $in: productIds },
      sold: { $ne: true },
      source: 'auction',
    })
      .select('_id quantity')
      .lean()

    for (const p of products) {
      const pidStr = p._id.toString()
      const auctionId = productIdToAuctionId.get(pidStr)
      if (!auctionId) continue

      const q = Number.isFinite(p.quantity) ? p.quantity : 1
      totalsMap.set(auctionId, (totalsMap.get(auctionId) || 0) + q)
    }
  }

  const auctions = docs.map((a) => {
    const aIdStr = a._id.toString()
    return {
      _id: aIdStr,
      title: a.title ?? '',
      location: a.location ?? '',
      startTime: a.startTime?.toISOString?.() ?? null,
      totalAvailableGoats: totalsMap.get(aIdStr) || 0,
    }
  })

  return {
    props: { auctions },
    revalidate: 30, // refresh every 30s in the background
  }
}
