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
          <strong>Starts:</strong> {auction.startTime ? new Date(auction.startTime).toLocaleString() : 'TBA'}<br/>
          <strong>Ends:</strong> {auction.endTime ? new Date(auction.endTime).toLocaleString() : 'TBA'}
        </p>
        {auction.description && <p className="lead">{auction.description}</p>}

        {/* If an external marketplace link is set, show the button BUT DO NOT HIDE the list */}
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

        {/* READ-ONLY list of goats in this auction */}
        <h4 className="mt-4 mb-3">Goats in this Auction</h4>
        {products.length ? (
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
                      onError={(e) => { e.currentTarget.style.display = 'none' }}
                    />
                  )}
                  <div className="card-body d-flex flex-column">
                    <h5 className="card-title">{p.name}</h5>
                    <p className="card-text">
                      <strong>Price:</strong> KSH {Number(p.price ?? 0).toLocaleString()}<br/>
                      <strong>Available:</strong> {p.quantity ?? 'N/A'}<br/>
                      <strong>Gender:</strong> {p.gender ?? 'N/A'}<br/>
                      <strong>Age:</strong> {p.ageRange ?? 'N/A'}
                    </p>
                    <div className="mt-auto">
                      <Link href={`/products/${p._id}`} className="btn btn-primary w-100">
                        View Details
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p>No goats have been added to this auction yet.</p>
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

  // Build IDs array robustly (accept strings or ObjectIds)
  const ids = Array.isArray(aDoc.items) ? aDoc.items : []
  const objectIds = ids
    .map((x) => {
      try { return new mongoose.Types.ObjectId(x) } catch { return null }
    })
    .filter(Boolean)

  // ❌ Remove source:'auction' filter — we want linked marketplace items too
  const pDocs = objectIds.length
    ? await Product.find({
        _id: { $in: objectIds },
        sold: { $ne: true },
      }).lean()
    : []

  const products = pDocs.map((p) => ({
    _id:      p._id.toString(),
    name:     p.name || p.title || 'Goat',
    price:    p.price ?? 0,
    quantity: p.quantity ?? p.stock ?? p.available ?? null,
    gender:   p.gender || null,
    ageRange: p.ageRange || p.age || null,
    images:   p.images || p.photos || [],
  }))

  return {
    props: {
      auction: {
        _id:         aDoc._id.toString(),
        title:       aDoc.title ?? '',
        description: aDoc.description || null,
        location:    aDoc.location || '',
        startTime:   aDoc.startTime?.toISOString?.() ?? null,
        endTime:     aDoc.endTime?.toISOString?.() ?? null,
        externalLink: aDoc.externalLink || '',
        externalLinkLabel: aDoc.externalLinkLabel || '',
      },
      products,
    },
  }
}
