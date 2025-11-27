// pages/auctions/[id].js
import Head from 'next/head'
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'

export default function AuctionDetail({ auction }) {
  if (!auction) {
    return (
      <main className="container py-5">
        <p className="text-center">Auction not found.</p>
      </main>
    )
  }

  const availableGoats = auction.totalGoatsSupplied ?? 0

  return (
    <>
      <Head>
        <title>{auction.title} • EfarmerKE Auctions</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <main className="container py-4">
        <h2 className="mb-3">{auction.title}</h2>

        <p className="text-muted">
          <strong>Location:</strong> {auction.location || 'TBA'}
          <br />
          <strong>Starts:</strong>{' '}
          {auction.startTime
            ? new Date(auction.startTime).toLocaleString()
            : 'TBA'}
          <br />
          <strong>Ends:</strong>{' '}
          {auction.endTime
            ? new Date(auction.endTime).toLocaleString()
            : 'TBA'}
        </p>

        {auction.description && (
          <p className="lead">{auction.description}</p>
        )}

        {/* Optional external link to the general marketplace */}
        {auction.externalLink && (
          <div className="text-center my-4">
            <a
              href={auction.externalLink}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-auctions btn-lg px-4"
            >
              {auction.externalLinkLabel || 'View Products'}
            </a>
          </div>
        )}

        <hr />

        <h4 className="mt-4 mb-3">Goats in this Auction</h4>
        <p>
          <strong>Total available goats:</strong> {availableGoats}
        </p>

        {/* If in future you want an admin-only breakdown, you can add it here,
            but keep farmer names out of the public UI. */}
      </main>

      <style jsx>{`
        .btn-auctions {
          background-color: #ffb400;
          color: #001f3f;
          border: none;
          font-weight: 600;
        }
        .btn-auctions:hover {
          background-color: #e0a800;
          color: #fff;
        }
      `}</style>
    </>
  )
}

// ✅ Always fetch fresh data on every request
export async function getServerSideProps({ params }) {
  await dbConnect()

  const doc = await Auction.findById(params.id)
    .select(
      'title description location startTime endTime externalLink externalLinkLabel totalGoatsSupplied'
    )
    .lean()

  if (!doc) {
    return { props: { auction: null } }
  }

  return {
    props: {
      auction: {
        _id: doc._id.toString(),
        title: doc.title ?? '',
        description: doc.description || '',
        location: doc.location || '',
        startTime: doc.startTime?.toISOString?.() ?? null,
        endTime: doc.endTime?.toISOString?.() ?? null,
        externalLink: doc.externalLink || '',
        externalLinkLabel: doc.externalLinkLabel || '',
        totalGoatsSupplied: doc.totalGoatsSupplied ?? 0,
      },
    },
  }
}
