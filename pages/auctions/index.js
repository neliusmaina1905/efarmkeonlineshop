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

// ✅ ISR + fast totals (one MongoDB aggregation)
export async function getStaticProps() {
  const dbConnect = (await import('../../lib/mongodb')).default
  const Auction = (await import('../../models/Auction')).default

  await dbConnect()
  const now = new Date()

  const rows = await Auction.aggregate([
    {
      $match: {
        // ✅ visibility: show if either isActive OR isPublished is not explicitly false
        $or: [{ isActive: { $ne: false } }, { isPublished: { $ne: false } }],

        // ✅ time: upcoming OR running (safe even if some docs miss endTime)
        $or: [{ startTime: { $gte: now } }, { endTime: { $gte: now } }],
      },
    },
    { $sort: { startTime: 1 } },
    { $project: { title: 1, location: 1, startTime: 1, items: 1 } },

    // ✅ Join products in one go
    {
      $lookup: {
        from: 'products',
        let: { itemIds: '$items' },
        pipeline: [
          { $match: { $expr: { $in: ['$_id', '$$itemIds'] } } },
          { $match: { sold: { $ne: true }, source: 'auction' } },
          { $project: { quantity: 1 } },
        ],
        as: 'prods',
      },
    },

    // ✅ Sum quantities
    {
      $addFields: {
        totalAvailableGoats: {
          $sum: {
            $map: {
              input: '$prods',
              as: 'p',
              in: { $ifNull: ['$$p.quantity', 1] },
            },
          },
        },
      },
    },

    { $project: { prods: 0 } },
  ])

  const auctions = rows.map((a) => ({
    _id: a._id.toString(),
    title: a.title ?? '',
    location: a.location ?? '',
    startTime: a.startTime ? new Date(a.startTime).toISOString() : null,
    totalAvailableGoats: a.totalAvailableGoats || 0,
  }))

  return {
    props: { auctions },
    revalidate: 300, // ✅ 5 minutes
  }
}
