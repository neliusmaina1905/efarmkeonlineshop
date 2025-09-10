// pages/admin/auctions/[id].js
import Head from 'next/head'
import { useState } from 'react'
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'

const AGE_RANGES = ['1-6 months','7-12 months','13-24 months','25+ months']

export default function AdminAuctionDetail({ auction, products }) {
  const [list, setList] = useState(products)
  const [editingId, setEditingId] = useState(null)

  const [form, setForm] = useState({
    name:'', description:'', price:'', quantity:'', gender:'Buck', ageRange:''
  })
  const [imageFiles, setImageFiles] = useState([])
  const [videoFile, setVideoFile]   = useState(null)
  const [busy, setBusy]             = useState(false)
  const [msg, setMsg]               = useState(null)
  const [err, setErr]               = useState(null)

  // NEW: per-product busy when toggling archive
  const [busyId, setBusyId] = useState(null)

  // NEW: external marketplace link state
  const [ext, setExt] = useState({
    externalLink: auction.externalLink || '',
    externalLinkLabel: auction.externalLinkLabel || 'View Products'
  })
  const [savingExt, setSavingExt] = useState(false)

  async function saveExternalLink() {
    setSavingExt(true); setErr(null); setMsg(null)
    try {
      const res = await fetch(`/api/auctions/${auction._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ext),
      })
      if (!res.ok) throw new Error(await res.text() || 'Failed to save link')
      setMsg('Marketplace link saved.')
    } catch (e) {
      setErr(e.message)
    } finally {
      setSavingExt(false)
    }
  }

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

  const resetForm = () => {
    setEditingId(null)
    setForm({ name:'', description:'', price:'', quantity:'', gender:'Buck', ageRange:'' })
    setImageFiles([]); setVideoFile(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setBusy(true); setMsg(null); setErr(null)
    try {
      if (!form.name.trim()) throw new Error('Name is required')
      if (!form.ageRange)    throw new Error('Please select an age range')
      if (!form.price || Number(form.price) <= 0) throw new Error('Price must be > 0')
      if (form.quantity === '' || Number.isNaN(Number(form.quantity))) throw new Error('Quantity must be a number')

      const images = await Promise.all(imageFiles.map(uploadFile))
      const video  = videoFile ? await uploadFile(videoFile) : undefined

      if (editingId) {
        // UPDATE existing goat
        const res = await fetch(`/api/products/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            price: Number(form.price),
            quantity: Number(form.quantity),
            images, ...(video ? { video } : {}),
            source: 'auction',
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Update failed')

        setList(prev => prev.map(p => p._id === editingId ? { ...p, ...data } : p))
        setMsg('Goat updated.')
        resetForm()
      } else {
        // CREATE new goat in this auction
        const res = await fetch(`/api/auctions/${auction._id}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            price: Number(form.price),
            quantity: Number(form.quantity),
            images, ...(video ? { video } : {}),
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to add goat')
        setList(prev => [data.product, ...prev])
        setMsg('Goat created and added to this auction.')
        resetForm()
      }
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  const startEdit = (p) => {
    setEditingId(p._id)
    setForm({
      name: p.name || '',
      description: p.description || '',
      price: String(p.price ?? ''),
      quantity: String(p.quantity ?? '0'),
      gender: p.gender || 'Buck',
      ageRange: p.ageRange || '',
    })
    setImageFiles([]); setVideoFile(null)
    setMsg(null); setErr(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Archive / Unarchive toggle
  async function toggleArchive(prod) {
    try {
      setBusyId(prod._id)
      const res = await fetch(`/api/products/${prod._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sold: !prod.sold,
          source: 'auction',
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to update')
      setList(prev => prev.map(p => p._id === prod._id ? { ...p, sold: data.sold } : p))
      setMsg(!prod.sold ? 'Goat archived.' : 'Goat unarchived.')
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (id) => {
    if (!confirm('Permanently delete this goat from the auction?')) return
    setBusy(true); setErr(null); setMsg(null)
    try {
      const res = await fetch(`/api/auctions/${auction._id}/items`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: id, hardDelete: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Delete failed')
      setList(prev => prev.filter(p => p._id !== id))
      if (editingId === id) resetForm()
      setMsg('Goat deleted.')
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Head><title>Admin • {auction.title}</title></Head>
      <main className="container py-4">
        <h2 className="mb-3">{auction.title}</h2>

        {/* External marketplace link */}
        <section className="mb-4">
          <h5 className="mb-2">External Marketplace Link</h5>
          {msg && <div className="alert alert-success">{msg}</div>}
          {err && <div className="alert alert-danger">{err}</div>}
          <div className="row g-3">
            <div className="col-md-8">
              <label className="form-label">URL</label>
              <input
                type="url"
                className="form-control"
                placeholder="https://example.com/products?auction=123"
                value={ext.externalLink}
                onChange={e => setExt(s => ({ ...s, externalLink: e.target.value }))}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label">Button Text</label>
              <input
                type="text"
                className="form-control"
                placeholder="View Products"
                value={ext.externalLinkLabel}
                onChange={e => setExt(s => ({ ...s, externalLinkLabel: e.target.value }))}
              />
            </div>
            <div className="col-12">
              <button
                type="button"
                className="btn btn-warning"
                onClick={saveExternalLink}
                disabled={savingExt}
              >
                {savingExt ? 'Saving…' : 'Save Link'}
              </button>
              {(ext.externalLink || auction.externalLink) && (
                <a
                  href={ext.externalLink || auction.externalLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline-secondary ms-2"
                >
                  Open current
                </a>
              )}
            </div>
          </div>
        </section>

        {/* Add/Edit goat form */}
        <section className="mt-4 mb-5">
          <h5 className="mb-3">{editingId ? 'Edit Goat in this Auction' : 'Add a Goat to this Auction'}</h5>

          <form onSubmit={handleSubmit} className="row g-3" encType="multipart/form-data">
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
              <button className="btn btn-primary me-2" disabled={busy}>
                {busy ? (editingId ? 'Updating…' : 'Saving…') : (editingId ? 'Update Goat' : 'Add Goat')}
              </button>
              {editingId && !busy && (
                <button type="button" className="btn btn-outline-secondary" onClick={resetForm}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        <h4 className="mt-4 mb-3">Goats in this Auction</h4>
        <ul className="list-group">
          {list.map(p => {
            const archived = !!p.sold
            const toggleLabel = archived ? 'Unarchive' : 'Archive'
            return (
              <li key={p._id} className="list-group-item d-flex justify-content-between align-items-center">
                <div>
                  <strong>{p.name}</strong> — KSH {Number(p.price ?? 0).toLocaleString()}
                  <div className="text-muted">
                    {p.gender} • {p.ageRange} • qty {p.quantity ?? 0}
                    {archived && <span className="ms-2 badge bg-secondary">archived</span>}
                  </div>
                </div>
                <div className="btn-group">
                  <button className="btn btn-sm btn-outline-primary" onClick={() => startEdit(p)}>Edit</button>
                  <button
                    className="btn btn-sm btn-outline-secondary"
                    disabled={busyId === p._id}
                    onClick={() => toggleArchive(p)}
                    title={archived ? 'Make visible & purchasable again' : 'Hide from buyers'}
                  >
                    {busyId === p._id ? 'Saving…' : toggleLabel}
                  </button>
                  <button className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(p._id)}>Delete</button>
                </div>
              </li>
            )
          })}
          {!list.length && <li className="list-group-item">None yet.</li>}
        </ul>
      </main>
    </>
  )
}

export async function getServerSideProps({ params }) {
  await dbConnect()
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
    sold: !!p.sold,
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

        // NEW: pass external link + label
        externalLink: aDoc.externalLink || '',
        externalLinkLabel: aDoc.externalLinkLabel || '',
      },
      products,
    }
  }
}
