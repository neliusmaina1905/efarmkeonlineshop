import Head from 'next/head'
import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/router'
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'
import Product from '../../models/Product'

export default function AuctionDetail({ auction, products }) {
  const router = useRouter()

  // Local state so we can append newly added products without waiting for ISR
  const [list, setList] = useState(products)
  const [adding, setAdding] = useState(false)
  const [productId, setProductId] = useState('')
  const [msg, setMsg] = useState(null)
  const [err, setErr] = useState(null)

  async function handleAdd(e) {
    e.preventDefault()
    setAdding(true); setErr(null); setMsg(null)
    try {
      const res = await fetch(`/api/auctions/${auction._id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: productId.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to add goat')

      // Append the returned product to UI immediately
      setList(prev => {
        if (prev.find(p => p._id === data.product._id)) return prev // avoid dupes
        return [data.product, ...prev]
      })
      setMsg('Goat added to auction.')
      setProductId('')

      // Optional: refresh the route to sync URL-state if needed
      // await router.replace(router.asPath)
    } catch (e) {
      setErr(e.message)
    } finally {
      setAdding(false)
    }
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
        <h2 className="mb-3">{auction.title}</h2>
        <p className="text-muted">
          <strong>Location:</strong> {auction.location}<br/>
          <strong>Starts:</strong> {new Date(auction.startTime).toLocaleString()}<br/>
          <strong>Ends:</strong> {new Date(auction.endTime).toLocaleString()}
        </p>
        {auction.description && <p className="lead">{auction.description}</p>}

        {/* --- Add goat to this auction (by Product ID) --- */}
        <section className="mt-4 mb-5">
          <h5 className="mb-3">Add Goat to Auction</h5>
          <form onSubmit={handleAdd} className="row g-2" style={{maxWidth: 520}}>
            <div className="col-12">
              <input
                type="text"
                className="form-control"
                placeholder="Enter Product ID (Mongo _id)"
                value={productId}
                onChange={e => setProductId(e.target.value)}
                required
              />
            </div>
            <div className="col-12">
              <button className="btn btn-primary" disabled={adding}>
                {adding ? 'Adding…' : 'Add Goat'}
              </button>
            </div>
          </form>
          {msg && <div className="alert alert-success mt-3">{msg}</div>}
          {err && <div className="alert alert-danger mt-3">{err}</div>}
        </section>

        <h4 className="mt-4 mb-3">Goats in this Auction</h4>
        {list.length > 0 ? (
          <div className="row">
            {list.map((prod) => (
              <div key={prod._id} className="col-md-4 mb-4">
                <div className="card h-100 shadow-sm">
                  <img
                    src={prod.images?.[0] || ''}
                    className="card-img-top"
                    alt={prod.name}
                    style={{ objectFit: 'cover', height: '220px' }}
                    onError={(e)=>{e.currentTarget.style.display='none'}}
                  />
                  <div className="card-body d-flex flex-column">
                    <h5 className="card-title">{prod.name}</h5>
                    <p className="card-text">
                      <strong>Price:</strong> KSH {Number(prod.price ?? 0).toLocaleString()}
                      <br/>
                      <strong>Available:</strong> {prod.quantity ?? 'N/A'}
                      <br/>
                      <strong>Gender:</strong> {prod.gender ?? 'N/A'}
                    </p>
                    <div className="mt-auto">
                      <Link href={`/products/${prod._id}`} legacyBehavior>
                        <a className="btn btn-primary w-100">View Details</a>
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
  const now = new Date()
  const raw = await Auction.find({ startTime: { $gte: now } })
    .select('_id')
    .lean()
  const paths = raw.map((a) => ({ params: { id: a._id.toString() } }))
  return { paths, fallback: 'blocking' }
}

export async function getStaticProps({ params }) {
  await dbConnect()
  const aDoc = await Auction.findById(params.id).lean()
  if (!aDoc) return { notFound: true }

  const pDocs = aDoc.items?.length
    ? await Product.find({ _id: { $in: aDoc.items } }).lean()
    : []

  const products = pDocs.map((p) => ({
    _id:      p._id.toString(),
    name:     p.name,
    price:    p.price,
    quantity: p.quantity != null ? p.quantity : null,
    gender:   p.gender || null,
    images:   p.images || [],
  }))

  return {
    props: {
      auction: {
        _id:         aDoc._id.toString(),
        title:       aDoc.title,
        description: aDoc.description || null,
        location:    aDoc.location || '',
        startTime:   aDoc.startTime.toISOString(),
        endTime:     aDoc.endTime.toISOString(),
      },
      products,
    },
    revalidate: 60,
  }
}
