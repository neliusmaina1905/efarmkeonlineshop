// pages/auctions/[id].js
import Head from 'next/head'
import Link from 'next/link'
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'
import Product from '../../models/Product'
import mongoose from 'mongoose'

export default function AuctionDetail({ auction, products }) {
  if (!auction) {
    return (
      <main className="container py-5">
        <p className="text-center">Auction not found.</p>
      </main>
    )
  }

  return (
    <>
      <Head>
        <title>{auction.title} • EfarmerKE Auctions</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <main className="container py-4">
        <h2 className="mb-3">{auction.title}</h2>
        <p className="text-muted">
          <strong>Location:</strong> {auction.location}<br/>
          <strong>Starts:</strong>{' '}
          {auction.startTime
            ? new Date(auction.startTime).toLocaleString()
            : 'TBA'}<br/>
          <strong>Ends:</strong>{' '}
          {auction.endTime
            ? new Date(auction.endTime).toLocaleString()
            : 'TBA'}
        </p>

        <p className="lead">
          <strong>Total available goats:</strong> {auction.totalGoatsSupplied ?? 0}
        </p>

        {auction.description && <p>{auction.description}</p>}

        {/* Optional external link to general marketplace listing */}
        {auction.externalLink && (
          <div className="text-center my-4">
            <a
              href={auction.externalLink}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-auctions btn-lg px-4"
            >
              {auction.externalLinkLabel || 'View all goats in marketplace'}
            </a>
          </div>
        )}

        <h4 className="mt-4 mb-3">Goats in this Auction</h4>

        {products.length > 0 ? (
          <>
            <p className="text-muted">
              The lots below are available for purchase online. Click “View
              Details” to choose delivery county and see transport charges.
            </p>
            <div className="row">
              {products.map((p) => (
                <div key={p._id} className="col-md-4 mb-4">
                  <div className="card h-100 shadow-sm">
                    {p.images?.[0] && (
                      <img
                        src={p.images[0]}
                        className="card-img-top"
                        alt={p.name}
                        style={{ objectFit: 'cover', height: 220 }}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                    )}
                    <div className="card-body d-flex flex-column">
                      <h5 className="card-title">{p.name}</h5>
                      <p className="card-text">
                        <strong>Price:</strong>{' '}
                        KSH {Number(p.price ?? 0).toLocaleString()}<br/>
                        <strong>Available:</strong> {p.quantity ?? 'N/A'}<br/>
                        {p.gender && (
                          <>
                            <strong>Gender:</strong> {p.gender}<br/>
                          </>
                        )}
                        {p.ageRange && (
                          <>
                            <strong>Age:</strong> {p.ageRange}
                          </>
                        )}
                      </p>
                      <div className="mt-auto">
                        {/* 🔗 THIS is the purchase flow – goes to existing product page */}
                        <Link
                          href={`/products/${p._id}`}
                          className="btn btn-primary w-100"
                        >
                          View Details
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p>
            No specific sale lots have been published for this auction yet.
            Once the admin creates sale lots and attaches them to this auction,
            they will appear here with price and purchase options.
          </p>
        )}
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

  const aDoc = await Auction.findById(params.id).lean()
  if (!aDoc) return { notFound: true }

  // Build Product IDs from auction.items
  const ids = Array.isArray(aDoc.items) ? aDoc.items : []
  const objectIds = ids
    .map((x) => {
      try {
        return new mongoose.Types.ObjectId(x)
      } catch {
        return null
      }
    })
    .filter(Boolean)

  let products = []
  if (objectIds.length) {
    const pDocs = await Product.find({
      _id: { $in: objectIds },
      sold: { $ne: true },
    }).lean()

    products = pDocs.map((p) => ({
      _id: p._id.toString(),
      name: p.name || p.title || 'Goat lot',
      price: p.price ?? 0,
      quantity: p.quantity ?? p.stock ?? p.available ?? null,
      gender: p.gender || null,
      ageRange: p.ageRange || p.age || null,
      images: p.images || p.photos || [],
    }))
  }

  return {
    props: {
      auction: {
        _id: aDoc._id.toString(),
        title: aDoc.title ?? '',
        description: aDoc.description || null,
        location: aDoc.location || '',
        startTime: aDoc.startTime?.toISOString?.() ?? null,
        endTime: aDoc.endTime?.toISOString?.() ?? null,
        totalGoatsSupplied: aDoc.totalGoatsSupplied ?? 0,
        externalLink: aDoc.externalLink || '',
        externalLinkLabel: aDoc.externalLinkLabel || '',
      },
      products,
    },
  }
}
