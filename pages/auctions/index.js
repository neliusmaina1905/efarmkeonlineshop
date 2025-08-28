// pages/auctions/index.js
import Head from 'next/head'
import Link from 'next/link'
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'

export default function AuctionList({ auctions }) {
  return (
    <>
      <Head><title>Auctions • EfarmerKE</title></Head>
      <main className="container py-4">

        {/* Top bar with button back to marketplace */}
        <div className="d-flex justify-content-between mb-3">
          <Link href="/products" legacyBehavior>
            <a className="btn btn-success">← Go to Market</a>
          </Link>
        </div>

        <h2>Upcoming Auctions</h2>
        <div className="row">
          {auctions.map(a => (
            <div key={a._id} className="col-md-4 mb-4">
              <div className="card h-100">
                <div className="card-body d-flex flex-column">
                  <h5 className="card-title">{a.title || 'Untitled Auction'}</h5>
                  <p>
                    <strong>Location:</strong> {a.location || 'TBA'}
                    <br/>
                    <strong>Starts:</strong>{' '}
                    {a.startTime ? new Date(a.startTime).toLocaleString() : 'TBA'}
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
          {auctions.length === 0 && <p>No upcoming auctions.</p>}
        </div>
      </main>
    </>
  )
}

export async function getStaticProps() {
  try {
    await dbConnect()
    const now = new Date()
    const raw = await Auction.find({ startTime: { $gte: now } })
      .sort({ startTime: 1 })
      .lean()

    const auctions = raw.map(a => ({
      _id:       a._id.toString(),
      title:     a.title ?? '',
      location:  a.location ?? '',
      startTime: a.startTime instanceof Date ? a.startTime.toISOString() : null,
    }))

    return { props: { auctions }, revalidate: 60 }
  } catch (err) {
    console.error('auctions/index getStaticProps error:', err)
    return { props: { auctions: [] }, revalidate: 60 }
  }
}
