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

  // 1) Work out total available
  const totalFromProducts = products.reduce(
    (sum, p) => sum + Number(p.quantity || 0),
    0
  )
  const totalAvailable =
    products.length > 0
      ? totalFromProducts
      : (auction.totalGoatsSupplied ?? 0)

  // 2) Ensure there is at least one "lot" when totalAvailable > 0
  //    If there are no real product docs, create a virtual aggregate lot.
  const displayProducts =
    products.length > 0
      ? products
      : totalAvailable > 0
      ? [
          {
            _id: auction._id, // virtual id, we won't link to /products/[id]
            name: auction.title || 'Auction Goats',
            price: 0,
            quantity: totalAvailable,
            images: [],
            shortDescription:
              'All goats allocated to this auction (physical sale – ask staff to place an order).',
            isVirtual: true,
          },
        ]
      : []

  return (
    <>
      <Head>
        <title>{auction.title} • EfarmerKE Auctions</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <main className="container py-4">
        <Link href="/auctions" className="btn btn-outline-primary mb-3">
          ← Back to Auctions
        </Link>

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
          <p className="lead mb-3">{auction.description}</p>
        )}

        {/* total always matches either attached lots or aggregate count */}
        <p className="h5 mt-3 mb-4">
          <strong>Total available goats:</strong>{' '}
          {totalAvailable}
        </p>

        <h4 className="mt-4 mb-3">Goats in this Auction</h4>

        {displayProducts.length === 0 ? (
          <p>
            No goats are currently allocated to this auction. Once goats are
            added, they will appear here with quantities and options.
          </p>
        ) : (
          <div className="row">
            {displayProducts.map((p) => (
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
                    <p className="card-text mb-2">
                      {!p.isVirtual && (
                        <>
                          <strong>Price:</strong>{' '}
                          KSH {Number(p.price ?? 0).toLocaleString()}
                          <br />
                        </>
                      )}
                      <strong>In stock:</strong>{' '}
                      {Number.isFinite(p.quantity) ? p.quantity : '—'}
                    </p>
                    {p.shortDescription && (
                      <p className="small text-muted flex-grow-1">
                        {p.shortDescription}
                      </p>
                    )}
                    <div className="mt-auto">
                      {!p.isVirtual ? (
                        <Link
                          href={`/products/${p._id}`}
                          className="btn btn-primary w-100"
                        >
                          View &amp; Buy
                        </Link>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-outline-secondary w-100"
                          disabled
                        >
                          Physical auction lot (ask staff to assist)
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </>
  )
}

// Always fetch fresh data
export async function getServerSideProps({ params }) {
  await dbConnect()

  const aDoc = await Auction.findById(params.id).lean()
  if (!aDoc) return { notFound: true }

  // build product IDs from auction.items (strings or ObjectIds)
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

  const pDocs = objectIds.length
    ? await Product.find({
        _id: { $in: objectIds },
        sold: { $ne: true },
      }).lean()
    : []

  const products = pDocs.map((p) => ({
    _id: p._id.toString(),
    name: p.name || p.title || 'Goat lot',
    price: p.price ?? 0,
    quantity: p.quantity ?? p.stock ?? p.available ?? null,
    images: p.images || p.photos || [],
    shortDescription: p.description
      ? String(p.description).slice(0, 120)
      : '',
  }))

  return {
    props: {
      auction: {
        _id: aDoc._id.toString(),
        title: aDoc.title ?? '',
        description: aDoc.description || '',
        location: aDoc.location || '',
        startTime: aDoc.startTime?.toISOString?.() ?? null,
        endTime: aDoc.endTime?.toISOString?.() ?? null,
        totalGoatsSupplied: aDoc.totalGoatsSupplied ?? 0,
      },
      products,
    },
  }
}
