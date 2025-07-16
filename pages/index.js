// pages/index.js
import Head from 'next/head'
import Link from 'next/link'
import dbConnect from '../lib/mongodb'
import Auction from '../models/Auction'

export default function Home({ auctions }) {
  return (
    <>
      <Head>
        <title>EfarmerKE | Marketplace for Goats</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      {/* Hero Section */}
      <section
        className="d-flex align-items-center justify-content-center text-center text-white"
        style={{
          background: 'linear-gradient(135deg, #0a2540 0%, #001f3f 100%)',
          minHeight: 'calc(100vh - 56px)',
          padding: '0 1rem',
        }}
      >
        <div>
          <h1 className="display-4 fw-bold mb-3">Welcome to EfarmerKE</h1>
          <p className="lead mb-4">
            Kenya’s premier online marketplace for quality goats.
            <br />
            Enjoy seamless payments, real-time tracking, and verified sellers.
          </p>

          <div className="d-flex justify-content-center gap-3 mb-5">
            <Link href="/products" prefetch={false} legacyBehavior>
              <a className="btn btn-success btn-lg px-4">Browse Goats</a>
            </Link>
            <a
              href="https://sokomoja360-app.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline-light btn-lg px-4"
              style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
            >
              Visit Sokomoja360
            </a>
          </div>

          <p className="lead">
            Sokomoja360 is your all‑in‑one Kenyan marketplace for buying and
            selling everything else—fresh produce, artisan crafts,
            electronics, home goods, and more.
          </p>
        </div>
      </section>

      {/* Upcoming Auctions */}
      <section className="my-5">
        <h3 className="text-center mb-4">Upcoming Auctions</h3>
        <div className="row">
          {auctions.length > 0 ? (
            auctions.map(a => (
              <div key={a._id} className="col-md-4 mb-4">
                <div className="card h-100 shadow-sm">
                  <div className="card-body d-flex flex-column">
                    <h5 className="card-title">{a.title}</h5>
                    <p className="card-text mb-3">
                      <strong>Location:</strong> {a.location}
                      <br />
                      <strong>Date:</strong>{' '}
                      {new Date(a.startTime).toLocaleDateString('en-KE', {
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                    <div className="mt-auto">
                      <Link href={`/auctions/${a._id}`} prefetch={false} legacyBehavior>
                        <a className="btn btn-outline-primary w-100">
                          View Auction
                        </a>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <p className="text-center">No auctions scheduled right now.</p>
          )}
        </div>
      </section>
    </>
  )
}

// Fetch upcoming auctions at build time (updates every 60s)
export async function getStaticProps() {
  await dbConnect()
  const now = new Date()
  const raw = await Auction.find({ startTime: { $gte: now } })
    .sort({ startTime: 1 })
    .lean()

  const auctions = raw.map(a => ({
    _id:       a._id.toString(),
    title:     a.title,
    location:  a.location,
    startTime: a.startTime.toISOString(),
  }))

  return {
    props: { auctions },
    revalidate: 60,
  }
}
