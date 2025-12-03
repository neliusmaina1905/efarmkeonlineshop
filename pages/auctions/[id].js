// pages/auctions/[id].js
import Head from 'next/head'
import Link from 'next/link'
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'
import Product from '../../models/Product'
import mongoose from 'mongoose'

export default function AuctionDetail({ auction, products, photos, error }) {
  // If SSR hit an error, show a friendly message instead of a 500
  if (error) {
    return (
      <main className="container py-5">
        <h2 className="mb-3">Oops!</h2>
        <p className="text-danger">
          There was a problem loading this auction: {error}
        </p>
      </main>
    )
  }

  if (!auction) {
    return (
      <main className="container py-5">
        <p className="text-center">Auction not found.</p>
      </main>
    )
  }

  const totalAvailable = auction.totalAvailable ?? 0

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

        <p className="h5 mt-3 mb-4">
          <strong>Total available goats:</strong> {totalAvailable}
        </p>

        <h4 className="mt-4 mb-3">Goats in this Auction</h4>

        {products.length === 0 ? (
          <p>No specific sale lots have been published for this auction yet.</p>
        ) : (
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
                    <p className="card-text mb-2">
                      <strong>Price:</strong>{' '}
                      KSH {Number(p.price ?? 0).toLocaleString()}
                      <br />
                      <strong>In stock:</strong>{' '}
                      {Number.isFinite(p.quantity) ? p.quantity : '—'}
                    </p>
                    {p.shortDescription && (
                      <p className="small text-muted flex-grow-1">
                        {p.shortDescription}
                      </p>
                    )}
                    <div className="mt-auto">
                      <Link
                        href={`/products/${p._id}`}
                        className="btn btn-primary w-100"
                      >
                        View &amp; Buy
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {photos.length > 0 && (
          <>
            <h5 className="mt-4 mb-3">Goats in this Auction</h5>
            <div className="row">
              {photos.map((ph) => (
                <div key={ph._id} className="col-md-3 col-sm-4 col-6 mb-3">
                  <div className="card h-100">
                    {ph.image && (
                      <img
                        src={ph.image}
                        alt="Auction goat"
                        className="card-img-top"
                        style={{ objectFit: 'cover', height: 180 }}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </>
  )
}

// Always fetch fresh data
export async function getServerSideProps({ params }) {
  try {
    await dbConnect()

    const auctionDoc = await Auction.findById(params.id)
    if (!auctionDoc) return { notFound: true }

    // 1) Load products from this auction's items array
    const ids = Array.isArray(auctionDoc.items) ? auctionDoc.items : []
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

    // 2) Total = sum of quantities of these products
    const totalAvailable = pDocs.reduce((sum, p) => {
      const q =
        typeof p.quantity === 'number' && Number.isFinite(p.quantity)
          ? p.quantity
          : 1
      return sum + q
    }, 0)

    const products = (pDocs || []).map((p) => ({
      _id: p._id.toString(),
      name: p.name || p.title || 'Goat lot',
      price: p.price ?? 0,
      quantity: p.quantity ?? p.stock ?? p.available ?? null,
      images: p.images || p.photos || [],
      shortDescription: p.description
        ? String(p.description).slice(0, 120)
        : '',
    }))

    // 3) Farmer photos from approved farmerUploads on these products
    const photos = []
    for (const p of pDocs) {
      if (Array.isArray(p.farmerUploads)) {
        p.farmerUploads.forEach((fu, idx) => {
          if (
            fu &&
            fu.approved === true &&
            fu.removed !== true && // <-- ignore removed uploads
            fu.imageUrl
          ) {
            // Safely derive a key for this upload
            let uploadKey = null

            if (fu._id && typeof fu._id.toString === 'function') {
              uploadKey = fu._id.toString()
            } else if (fu.uploadId) {
              uploadKey = String(fu.uploadId)
            } else {
              // Fallback: combine product id + index
              const baseId =
                (p._id &&
                  typeof p._id.toString === 'function' &&
                  p._id.toString()) ||
                String(p._id || 'upload')
              uploadKey = `${baseId}-${idx}`
            }

            photos.push({
              _id: uploadKey,
              image: fu.imageUrl,
            })
          }
        })
      }
    }

    const a = auctionDoc

    return {
      props: {
        error: null,
        auction: {
          _id: a._id.toString(),
          title: a.title ?? '',
          description: a.description || '',
          location: a.location || '',
          startTime: a.startTime?.toISOString?.() ?? null,
          endTime: a.endTime?.toISOString?.() ?? null,
          totalAvailable,
        },
        products,
        photos,
      },
    }
  } catch (err) {
    console.error('Error loading auction detail page', err)
    return {
      props: {
        error: err.message || 'Failed to load auction.',
        auction: null,
        products: [],
        photos: [],
      },
    }
  }
}
