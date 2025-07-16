//pages/auctions/index.js
import Head from 'next/head'
import Link from 'next/link'
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'

export default function AuctionList({ auctions }) {
  return (
    <>
      <Head><title>Auctions • EfarmerKE</title></Head>
      <main className="container py-4">
        <h2>Upcoming Auctions</h2>
        <div className="row">
          {auctions.map(a => (
            <div key={a._id} className="col-md-4 mb-4">
              <div className="card h-100">
                <div className="card-body d-flex flex-column">
                  <h5 className="card-title">{a.title}</h5>
                  <p>
                    <strong>Location:</strong> {a.location}
                    <br/>
                    <strong>Starts:</strong> {new Date(a.startTime).toLocaleString()}
                  </p>
                  <div className="mt-auto">
                    <Link href={`/auctions/${a._id}`} legacyBehavior>
                      <a className="btn btn-primary w-100">View</a>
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
  await dbConnect()
  const raw = await Auction.find({ startTime: { $gte: new Date() } })
    .sort({ startTime: 1 })
    .lean()
  const auctions = raw.map(a => ({
    _id:       a._id.toString(),
    title:     a.title,
    location:  a.location,
    startTime: a.startTime.toISOString(),
  }))
  return { props: { auctions }, revalidate: 60 }
}
