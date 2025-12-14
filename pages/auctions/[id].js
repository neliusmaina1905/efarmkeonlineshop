// pages/auctions/[id].js
import Head from 'next/head'
import Link from 'next/link'

export default function AuctionDetail({ auction, products, photos, error }) {
  if (error) {
    return (
      <main className="container py-5">
        <h2 className="mb-3">Oops!</h2>
        <p className="text-danger">There was a problem loading this auction: {error}</p>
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
          {auction.startTime ? new Date(auction.startTime).toLocaleString() : 'TBA'}
          <br />
          <strong>Ends:</strong>{' '}
          {auction.endTime ? new Date(auction.endTime).toLocaleString() : 'TBA'}
        </p>

        {auction.description ? <p className="lead mb-3">{auction.description}</p> : null}

        <p className="h5 mt-3 mb-4">
          <strong>Total available goats:</strong> {auction.totalAvailable || 0}
        </p>

        <h4 className="mt-4 mb-3">Goats in this Auction</h4>

        {products.length === 0 ? (
          <p>No specific sale lots have been published for this auction yet.</p>
        ) : (
          <div className="row">
            {products.map((p) => (
              <div key={p._id} className="col-md-4 mb-4">
                <div className="card h-100 shadow-sm">
                  {p.images?.[0] ? (
                    <img
                      src={p.images[0]}
                      className="card-img-top"
                      alt={p.name}
                      style={{ objectFit: 'cover', height: 220 }}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none'
                      }}
                    />
                  ) : null}

                  <div className="card-body d-flex flex-column">
                    <h5 className="card-title">{p.name}</h5>

                    <p className="card-text mb-2">
                      <strong>Price:</strong> KSH {Number(p.price || 0).toLocaleString()}
                      <br />
                      <strong>In stock:</strong> {Number.isFinite(p.quantity) ? p.quantity : '—'}
                    </p>

                    {p.shortDescription ? (
                      <p className="small text-muted flex-grow-1">{p.shortDescription}</p>
                    ) : null}

                    <div className="mt-auto">
                      <Link href={`/products/${p._id}`} className="btn btn-primary w-100">
                        View &amp; Buy
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {photos.length > 0 ? (
          <>
            <h5 className="mt-4 mb-3">Farmer Photos</h5>
            <div className="row">
              {photos.map((ph) => (
                <div key={ph._id} className="col-md-3 col-sm-4 col-6 mb-3">
                  <div className="card h-100">
                    {ph.image ? (
                      <img
                        src={ph.image}
                        alt="Auction goat"
                        className="card-img-top"
                        style={{ objectFit: 'cover', height: 180 }}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </main>
    </>
  )
}

export async function getStaticPaths() {
  // Build-time: don’t pre-render all auctions (fast builds)
  return { paths: [], fallback: 'blocking' }
}

export async function getStaticProps({ params }) {
  try {
    const dbConnect = (await import('../../lib/mongodb')).default
    const Auction = (await import('../../models/Auction')).default

    await dbConnect()

    const auctionId = params.id
    const rows = await Auction.aggregate([
      // ✅ visibility + time filter (matches isActive OR isPublished, and hides fully ended auctions)
      {
        $match: {
          _id: new (require('mongoose')).Types.ObjectId(auctionId),
          $or: [{ isActive: { $ne: false } }, { isPublished: { $ne: false } }],
          $or: [{ startTime: { $gte: new Date() } }, { endTime: { $gte: new Date() } }],
        },
      },

      {
        $lookup: {
          from: 'products',
          let: { itemIds: '$items' },
          pipeline: [
            { $match: { $expr: { $in: ['$_id', '$$itemIds'] } } },
            { $match: { sold: { $ne: true } } },
            {
              $project: {
                name: 1,
                price: 1,
                quantity: 1,
                description: 1,
                images: 1,
                farmerUploads: 1,
                source: 1,
              },
            },
          ],
          as: 'prods',
        },
      },

      // totalAvailable = sum(quantity) (fallback to 1)
      {
        $addFields: {
          totalAvailable: {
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

      {
        $project: {
          title: 1,
          description: 1,
          location: 1,
          startTime: 1,
          endTime: 1,
          totalAvailable: 1,
          prods: 1,
        },
      },
    ])

    if (!rows.length) return { notFound: true, revalidate: 300 }

    const doc = rows[0]

    const products = (doc.prods || []).map((p) => ({
      _id: p._id.toString(),
      name: p.name || 'Goat lot',
      price: p.price ?? 0,
      quantity: p.quantity ?? null,
      images: Array.isArray(p.images) ? p.images : [],
      shortDescription: p.description ? String(p.description).slice(0, 120) : '',
    }))

    // Extract approved farmer photos (cheap loop, but much smaller data now)
    const photos = []
    for (const p of doc.prods || []) {
      const uploads = Array.isArray(p.farmerUploads) ? p.farmerUploads : []
      uploads.forEach((fu, idx) => {
        if (fu?.approved === true && fu?.removed !== true && fu?.imageUrl) {
          photos.push({
            _id: fu._id?.toString?.() || fu.uploadId || `${p._id.toString()}-${idx}`,
            image: fu.imageUrl,
          })
        }
      })
    }

    return {
      props: {
        error: null,
        auction: {
          _id: doc._id.toString(),
          title: doc.title ?? '',
          description: doc.description ?? '',
          location: doc.location ?? '',
          startTime: doc.startTime ? new Date(doc.startTime).toISOString() : null,
          endTime: doc.endTime ? new Date(doc.endTime).toISOString() : null,
          totalAvailable: doc.totalAvailable || 0,
        },
        products,
        photos,
      },
      revalidate: 300, // 5 minutes
    }
  } catch (err) {
    console.error('Auction detail ISR error:', err)
    return {
      props: {
        error: err.message || 'Failed to load auction.',
        auction: null,
        products: [],
        photos: [],
      },
      revalidate: 60,
    }
  }
}
