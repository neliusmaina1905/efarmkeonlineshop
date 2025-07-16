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
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <main className="container py-4">
        <h2 className="mb-3">{auction.title}</h2>
        <p className="text-muted">
          <strong>Location:</strong> {auction.location}<br/>
          <strong>Starts:</strong>{' '}
          {new Date(auction.startTime).toLocaleString()}<br/>
          <strong>Ends:</strong>{' '}
          {new Date(auction.endTime).toLocaleString()}
        </p>
        {auction.description && (
          <p className="lead">{auction.description}</p>
        )}

        <h4 className="mt-5 mb-3">Goats in this Auction</h4>
        {products.length > 0 ? (
          <div className="row">
            {products.map(prod => (
              <div key={prod._id} className="col-md-4 mb-4">
                <div className="card h-100 shadow-sm">
                  <img
                    src={prod.images[0] || ''}
                    className="card-img-top"
                    alt={prod.name}
                    style={{ objectFit: 'cover', height: '220px' }}
                  />
                  <div className="card-body d-flex flex-column">
                    <h5 className="card-title">{prod.name}</h5>
                    <p className="card-text">
                      <strong>Price:</strong> KSH {prod.price.toLocaleString()}
                      <br/>
                      <strong>Available:</strong> {prod.quantity}
                      <br/>
                      <strong>Gender:</strong> {prod.gender}
                    </p>
                    <div className="mt-auto">
                      <Link href={`/products/${prod._id}`} legacyBehavior>
                        <a className="btn btn-primary w-100">
                          View Details
                        </a>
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
    </>
  )
}

export async function getStaticPaths() {
  await dbConnect()
  // Only pre-render upcoming auctions; others can be generated on-demand
  const now = new Date()
  const raw = await Auction.find({ startTime: { $gte: now } })
    .select('_id')
    .lean()
  const paths = raw.map(a => ({ params: { id: a._id.toString() } }))
  return { paths, fallback: 'blocking' }
}

export async function getStaticProps({ params }) {
  await dbConnect()
  const aDoc = await Auction.findById(params.id).lean()
  if (!aDoc) {
    return { notFound: true }
  }

  // fetch all products in the auction
  const pDocs = await Product.find({ _id: { $in: aDoc.items } }).lean()
  const products = pDocs.map(p => ({
    _id:       p._id.toString(),
    name:      p.name,
    price:     p.price,
    quantity:  p.quantity,
    gender:    p.gender || '',
    images:    p.images || [],
  }))

  const auction = {
    _id:         aDoc._id.toString(),
    title:       aDoc.title,
    description: aDoc.description || '',
    location:    aDoc.location,
    startTime:   aDoc.startTime.toISOString(),
    endTime:     aDoc.endTime.toISOString(),
  }

  return {
    props: { auction, products },
    revalidate: 60, // update every minute
  }
}
