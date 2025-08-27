// pages/auctions/[id].js
import Head from 'next/head'
import Link from 'next/link'
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'
import Product from '../../models/Product'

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
      </Head>

      <main className="container py-4">
        <h2 className="mb-3">{auction.title}</h2>
        <p className="text-muted">
          <strong>Location:</strong> {auction.location}<br/>
          <strong>Starts:</strong> {new Date(auction.startTime).toLocaleString()}<br/>
          <strong>Ends:</strong> {new Date(auction.endTime).toLocaleString()}
        </p>
        {auction.description && <p className="lead">{auction.description}</p>}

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
                      style={{ objectFit:'cover', height:220 }}
                      onError={(e)=>{ e.currentTarget.style.display='none' }}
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
        ) : <p>No goats have been added to this auction yet.</p>}
      </main>
    </>
  )
}

export async function getStaticPaths() {
  await dbConnect()
  const now = new Date()
  const raw = await Auction.find({ startTime: { $gte: now } }).select('_id').lean()
  const paths = raw.map(a => ({ params: { id: a._id.toString() } }))
  return { paths, fallback: 'blocking' }
}

export async function getStaticProps({ params }) {
  await dbConnect()
  const aDoc = await Auction.findById(params.id).lean()
  if (!aDoc) return { notFound: true }

  // only show auction-scoped goats (keeps it independent from catalog)
  const pDocs = aDoc.items?.length
    ? await Product.find({ _id: { $in: aDoc.items }, source: 'auction' }).lean()
    : []

  const products = pDocs.map(p => ({
    _id:      p._id.toString(),
    name:     p.name,
    price:    p.price,
    quantity: p.quantity ?? null,
    gender:   p.gender || null,
    ageRange: p.ageRange || null,
    images:   p.images || [],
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
      },
      products,
    },
    revalidate: 60,
  }
}
