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

  // Prefer the combined total sent from the server.
  // Fall back to summing visible products if for some reason it is missing.
  const fallbackFromProducts = products.reduce(
    (sum, p) => sum + Number(p.quantity || 0),
    0
  )
  const totalAvailable = Number.isFinite(auction.totalAvailable)
    ? auction.totalAvailable
    : fallbackFromProducts

  return (
    <>
      <Head>
        <title>{auction.title} • EfarmerKE Auctions</title>
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1"
        />
      </Head>

      <main className="container py-4">
        <Link
          href="/auctions"
          className="btn btn-outline-primary mb-3"
        >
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
          <strong>Total available goats:</strong>{' '}
          {totalAvailable}
        </p>

        <h4 className="mt-4 mb-3">Goats in this Auction</h4>

        {products.length === 0 ? (
          <p>
            No specific sale lots have been published for this auction yet.
          </p>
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
      </main>
    </>
  )
}

// Always fetch fresh data and auto-repair online lot if missing
export async function getServerSideProps({ params }) {
  await dbConnect()

  // Get a live (non-lean) doc so we can modify it if needed
  const auctionDoc = await Auction.findById(params.id)
  if (!auctionDoc) return { notFound: true }

  // Build product IDs from auction.items (strings or ObjectIds)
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

  let pDocs = objectIds.length
    ? await Product.find({
        _id: { $in: objectIds },
        sold: { $ne: true },
      })
    : []

  // 🔧 AUTO-REPAIR:
  // If the auction claims to have goats but there are no valid
  // product docs attached, create a single online lot and attach it.
  if (
    (!pDocs || pDocs.length === 0) &&
    Number(auctionDoc.totalGoatsSupplied || 0) > 0
  ) {
    const quantity = Number(auctionDoc.totalGoatsSupplied || 0)

    const newProduct = await Product.create({
      name: auctionDoc.title || 'Auction Goats',
      description: auctionDoc.description || '',
      price:
        auctionDoc.basePrice ||
        auctionDoc.onlinePrice ||
        0, // if you have such fields
      quantity,
      sold: false,
      source: 'auction',
      images: auctionDoc.bannerImage ? [auctionDoc.bannerImage] : [],
    })

    auctionDoc.items = [newProduct._id]
    await auctionDoc.save()

    pDocs = [newProduct]
  }

  // 🧮 Extra goats from farmer-uploaded lots
  // (we identify them by farmerPhone or farmerUploadToken fields)
  const farmerLotsTotal = (pDocs || []).reduce((sum, p) => {
    const isFarmerLot =
      p.farmerPhone ||
      p.farmerUploadToken ||
      p.fromFarmerUpload
    if (!isFarmerLot) return sum
    return sum + Number(p.quantity || 0)
  }, 0)

  const baseTotal = Number(auctionDoc.totalGoatsSupplied || 0)
  const totalAvailable = baseTotal + farmerLotsTotal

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

  const a = auctionDoc

  return {
    props: {
      auction: {
        _id: a._id.toString(),
        title: a.title ?? '',
        description: a.description || '',
        location: a.location || '',
        startTime: a.startTime?.toISOString?.() ?? null,
        endTime: a.endTime?.toISOString?.() ?? null,
        totalGoatsSupplied: baseTotal,
        farmerLotsTotal,
        totalAvailable,
      },
      products,
    },
  }
}
