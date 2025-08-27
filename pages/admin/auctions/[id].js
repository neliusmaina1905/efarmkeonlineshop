// pages/admin/auctions/[id].js
import Head from 'next/head'
import { useState } from 'react'
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'

const AGE_RANGES = ['1-6 months', '7-12 months', '13-24 months', '25+ months']

export default function AdminAuctionDetail({ auction, products }) {
  const [list, setList] = useState(products)
  const [form, setForm] = useState({
    name: '', description: '', price: '', quantity: '', gender: 'Buck', ageRange: ''
  })
  const [imageFiles, setImageFiles] = useState([])
  const [videoFile, setVideoFile] = useState(null)
  const [adding, setAdding] = useState(false)
  const [msg, setMsg] = useState(null)
  const [err, setErr] = useState(null)

  const onChange = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }))
  const onImages = e => setImageFiles(Array.from(e.target.files || []))
  const onVideo  = e => setVideoFile(e.target.files?.[0] || null)

  const uploadFile = async (file) => {
    const fd = new FormData()
    fd.append('file', file)
    const r = await fetch('/api/upload', { method: 'POST', body: fd })
    if (!r.ok) throw new Error(await r.text() || 'Upload failed')
    return (await r.json()).url
  }

  const handleAdd = async (e) => {
    e.preventDefault()
    setAdding(true); setMsg(null); setErr(null)
    try {
      if (!form.name.trim()) throw new Error('Name is required')
      if (!form.ageRange) throw new Error('Please select an age range')
      if (!form.price || Number(form.price) <= 0) throw new Error('Price must be > 0')
      if (form.quantity === '' || Number.isNaN(Number(form.quantity))) throw new Error('Quantity must be a number')

      const images = await Promise.all(imageFiles.map(uploadFile))
      const video  = videoFile ? await uploadFile(videoFile) : undefined

      const res = await fetch(`/api/auctions/${auction._id}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          price: Number(form.price),
          quantity: Number(form.quantity),
          images, ...(video ? { video } : {}),
        })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to add goat')

      setList(prev => [data.product, ...prev])
      setForm({ name:'', description:'', price:'', quantity:'', gender:'Buck', ageRange:'' })
      setImageFiles([]); setVideoFile(null)
      setMsg('Goat created and added to this auction.')
    } catch (e) {
      setErr(e.message)
    } finally {
      setAdding(false)
    }
  }

  return (
    <>
      <Head><title>Admin • {auction.title}</title></Head>
      <main className="container py-4">
        <h2 className="mb-3">{auction.title}</h2>

        <section className="mt-4 mb-5">
          <h5 className="mb-3">Add a Goat to this Auction</h5>
          {msg && <div className="alert alert-success">{msg}</div>}
          {err && <div className="alert alert-danger">{err}</div>}
          <form onSubmit={handleAdd} className="row g-3">
            <div className="col-md-6">
              <label className="form-label">Name</label>
              <input name="name" value={form.name} onChange={onChange} required className="form-control" />
            </div>
            <div className="col-md-6">
              <label className="form-label">Price (KSH)</label>
              <input type="number" name="price" value={form.price} onChange={onChange} required className="form-control" />
            </div>
            <div className="col-md-6">
              <label className="form-label">Quantity</label>
              <input type="number" name="quantity" min="0" value={form.quantity} onChange={onChange} required className="form-control" />
            </div>
            <div className="col-md-6">
              <label className="form-label">Gender</label>
              <select name="gender" value={form.gender} onChange={onChange} required className="form-select">
                <option value="Buck">Buck</option>
                <option value="Doe">Doe</option>
              </select>
            </div>
            <div className="col-md-6">
              <label className="form-label">Age Range</label>
              <select name="ageRange" value={form.ageRange} onChange={onChange} required className="form-select">
                <option value="">-- Select --</option>
                {AGE_RANGES.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div className="col-12">
              <label className="form-label">Description</label>
              <textarea name="description" rows={3} value={form.description} onChange={onChange} className="form-control" />
            </div>
            <div className="col-md-6">
              <label className="form-label">Images</label>
              <input type="file" accept="image/*" multiple onChange={onImages} className="form-control" />
            </div>
            <div className="col-md-6">
              <label className="form-label">Video (optional)</label>
              <input type="file" accept="video/*" onChange={onVideo} className="form-control" />
            </div>
            <div className="col-12">
              <button className="btn btn-primary" disabled={adding}>
                {adding ? 'Adding…' : 'Add Goat'}
              </button>
            </div>
          </form>
        </section>

        <h4 className="mt-4 mb-3">Goats in this Auction</h4>
        <ul className="list-group">
          {list.map(p => (
            <li key={p._id} className="list-group-item d-flex justify-content-between">
              <span>{p.name} — KSH {Number(p.price ?? 0).toLocaleString()}</span>
              <span>{p.gender} • {p.ageRange} • qty {p.quantity ?? 0}</span>
            </li>
          ))}
          {!list.length && <li className="list-group-item">None yet.</li>}
        </ul>
      </main>
    </>
  )
}

/**
 * Server-side: no login required while ADMIN_BYPASS='true'.
 * If ADMIN_BYPASS !== 'true', we enforce NextAuth.
 */
export async function getServerSideProps(ctx) {
  const bypass = process.env.ADMIN_BYPASS === 'true'
  if (!bypass) {
    const { getServerSession } = await import('next-auth/next')
    const { authOptions }     = await import('../../api/auth/[...nextauth]')
    const session = await getServerSession(ctx.req, ctx.res, authOptions)
    if (!session || session.user?.role !== 'admin') {
      return {
        redirect: {
          destination: '/signin?callbackUrl=' + encodeURIComponent(ctx.resolvedUrl),
          permanent: false
        }
      }
    }
  }

  await dbConnect()
  const { params } = ctx
  const aDoc = await Auction.findById(params.id).lean()
  if (!aDoc) return { notFound: true }

  const pDocs = aDoc.items?.length
    ? await Product.find({ _id: { $in: aDoc.items }, source: 'auction' }).lean()
    : []

  const products = pDocs.map(p => ({
    _id: p._id.toString(),
    name: p.name,
    price: p.price,
    quantity: p.quantity ?? null,
    gender: p.gender || null,
    ageRange: p.ageRange || null,
    images: p.images || [],
  }))

  return {
    props: {
      auction: {
        _id: aDoc._id.toString(),
        title: aDoc.title ?? '',
        description: aDoc.description || null,
        location: aDoc.location || '',
        startTime: aDoc.startTime?.toISOString?.() ?? null,
        endTime: aDoc.endTime?.toISOString?.() ?? null,
      },
      products,
    }
  }
}
