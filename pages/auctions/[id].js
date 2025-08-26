import Head from 'next/head'
import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/router'
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'
import Product from '../../models/Product'

const AGE_RANGES = ['1-6 months', '7-12 months', '13-24 months', '25+ months']

export default function AuctionDetail({ auction, products }) {
  const router = useRouter()
  const [list, setList] = useState(products)

  // Create-and-attach form
  const [form, setForm] = useState({
    name: '', description: '',
    price: '', quantity: '',
    gender: 'Buck', ageRange: '',
  })
  const [imageFiles, setImageFiles] = useState([])
  const [videoFile,  setVideoFile]  = useState(null)
  const [adding, setAdding] = useState(false)
  const [msg, setMsg] = useState(null)
  const [err, setErr] = useState(null)

  const onChange = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }))
  const onImages = e => setImageFiles(Array.from(e.target.files || []))
  const onVideo  = e => setVideoFile(e.target.files?.[0] || null)

  // Reuse your existing upload endpoint
  const uploadFile = async (file) => {
    const fd = new FormData()
    fd.append('file', file)
    const r = await fetch('/api/upload', { method: 'POST', body: fd })
    if (!r.ok) throw new Error('Upload failed')
    const j = await r.json()
    return j.url
  }

  const handleAdd = async (e) => {
    e.preventDefault()
    setAdding(true); setMsg(null); setErr(null)
    try {
      // Upload media first -> get URLs
      const images = await Promise.all(imageFiles.map(uploadFile))
      const video  = videoFile ? await uploadFile(videoFile) : undefined

      // POST directly to auction “items” endpoint to create-and-attach
      const res = await fetch(`/api/auctions/${auction._id}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          price: Number(form.price),
          quantity: Number(form.quantity),
          images,
          ...(video ? { video } : {})
        })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to add goat')

      // Prepend to UI
      setList(prev => [data.product, ...prev])

      // Reset form
      setForm({ name:'', description:'', price:'', quantity:'', gender:'Buck', ageRange:'' })
      setImageFiles([]); setVideoFile(null)
      setMsg('Goat created and added to this auction.')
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

        {/* Create & attach goat to THIS auction */}
        <section className="mt-4 mb-5">
          <h5 className="mb-3">Add a Goat to this Auction</h5>
          <form onSubmit={handleAdd} className="row g-3">
            {msg && <div className="alert alert-success">{msg}</div>}
            {err && <div className="alert alert-danger">{err}</div>}

            <div className="col-md-6">
              <label className="form-label">Name</label>
              <input name="name" className="form-control" value={form.name} onChange={onChange} required />
            </div>
            <div className="col-md-6">
              <label className="form-label">Price (KSH)</label>
              <input type="number" name="price" className="form-control" value={form.price} onChange={onChange} required />
            </div>
            <div className="col-md-6">
              <label className="form-label">Quantity</label>
              <input type="number" name="quantity" min="0" className="form-control" value={form.quantity} onChange={onChange} required />
            </div>
            <div className="col-md-6">
              <label className="form-label">Gender</label>
              <select name="gender" className="form-select" value={form.gender} onChange={onChange} required>
                <option value="Buck">Buck</option>
                <option value="Doe">Doe</option>
              </select>
            </div>
            <div className="col-md-6">
              <label className="form-label">Age Range</label>
              <select name="ageRange" className="form-select" value={form.ageRange} onChange={onChange} required>
                <option value="">-- Select --</option>
                {AGE_RANGES.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div className="col-12">
              <label className="form-label">Description</label>
              <textarea name="description" className="form-control" rows={3} value={form.description} onChange={onChange} />
            </div>
            <div className="col-md-6">
              <label className="form-label">Images</label>
              <input type="file" accept="image/*" multiple className="form-control" onChange={onImages} />
            </div>
            <div className="col-md-6">
              <label className="form-label">Video (optional)</label>
              <input type="file" accept="video/*" className="form-control" onChange={onVideo} />
            </div>
            <div className="col-12">
              <button className="btn btn-primary" disabled={adding}>
                {adding ? 'Adding…' : 'Add Goat'}
              </button>
            </div>
          </form>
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
                    onError={(e)=>{ e.currentTarget.style.display='none' }}
                  />
                  <div className="card-body d-flex flex-column">
                    <h5 className="card-title">{prod.name}</h5>
                    <p className="card-text">
                      <strong>Price:</strong> KSH {Number(prod.price ?? 0).toLocaleString()}<br/>
                      <strong>Available:</strong> {prod.quantity ?? 'N/A'}<br/>
                      <strong>Gender:</strong> {prod.gender ?? 'N/A'}<br/>
                      <strong>Age:</strong> {prod.ageRange ?? 'N/A'}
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

  const pDocs = aDoc.items?.length
    ? await Product.find({ _id: { $in: aDoc.items } }).lean()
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
