// pages/admin/auctions/[id].js
import Head from 'next/head'
import { useState, useEffect } from 'react'
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'
import { computePerGoatSplit, computeLotSplit } from '../../../lib/revenue'

const AGE_RANGES = ['1-6 months', '7-12 months', '13-24 months', '25+ months']

// ✅ Pending farmer lots component (unchanged logic except new data shape already done earlier)
function PendingFarmerLots({ auctionId }) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [items, setItems] = useState([])
  const [approvingId, setApprovingId] = useState(null)

  const fetchPending = async () => {
    if (!auctionId) return
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/auctions/${auctionId}/pending-lots`)
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load pending lots')
      }
      setItems(data.items || [])
    } catch (err) {
      console.error(err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchPending()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auctionId])

  const handleApprove = async (productId, uploadId) => {
    if (!productId || !uploadId) return
    if (!confirm('Approve this photo and attach it to the lot?')) {
      return
    }
    setApprovingId(uploadId)
    try {
      const res = await fetch('/api/admin/products/approve-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, uploadId }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Approval failed')
      }
      // remove from local list
      setItems(prev => prev.filter(p => p._id !== uploadId))
    } catch (err) {
      console.error(err)
      alert(err.message)
    } finally {
      setApprovingId(null)
    }
  }

  return (
    <section className="mt-4">
      <h4>Pending farmer photos</h4>
      <p className="text-muted">
        These images were uploaded by farmers via the auction link and will be
        attached to the corresponding lot after you approve them.
      </p>

      {loading && <p>Loading pending photos…</p>}
      {error && <div className="alert alert-danger">{error}</div>}

      {!loading && !error && items.length === 0 && (
        <div className="alert alert-success">
          No pending farmer photos for this auction.
        </div>
      )}

      {!loading && items.length > 0 && (
        <div className="row g-3">
          {items.map(item => (
            <div className="col-md-4" key={item._id}>
              <div className="card h-100">
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    className="card-img-top"
                    alt="Farmer goat"
                    style={{ objectFit: 'cover', maxHeight: 180 }}
                  />
                )}
                <div className="card-body">
                  <p className="card-text">
                    <strong>Farmer phone:</strong> {item.phone || '—'}
                    <br />
                    <small className="text-muted">
                      Uploaded:{' '}
                      {item.uploadedAt
                        ? new Date(item.uploadedAt).toLocaleString()
                        : '—'}
                    </small>
                  </p>
                </div>
                <div className="card-footer bg-transparent border-top">
                  <button
                    className="btn btn-sm btn-success w-100"
                    onClick={() => handleApprove(item.productId, item._id)}
                    disabled={approvingId === item._id}
                  >
                    {approvingId === item._id
                      ? 'Approving…'
                      : 'Approve photo'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export default function AdminAuctionDetail({ auction, products }) {
  const [list, setList] = useState(products)
  const [editingId, setEditingId] = useState(null)

  const [form, setForm] = useState({
    name: '',
    description: '',
    price: '',
    quantity: '',
    gender: 'Buck',
    ageRange: '',
  })
  const [imageFiles, setImageFiles] = useState([])
  const [videoFile, setVideoFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [err, setErr] = useState(null)

  // per-product busy when toggling archive
  const [busyId, setBusyId] = useState(null)

  const onChange = e =>
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))
  const onImages = e => setImageFiles(Array.from(e.target.files || []))
  const onVideo = e => setVideoFile(e.target.files?.[0] || null)

  const uploadFile = async file => {
    const fd = new FormData()
    fd.append('file', file)
    const r = await fetch('/api/upload', { method: 'POST', body: fd })
    if (!r.ok) throw new Error((await r.text()) || 'Upload failed')
    return (await r.json()).url
  }

  const resetForm = () => {
    setEditingId(null)
    setForm({
      name: '',
      description: '',
      price: '',
      quantity: '',
      gender: 'Buck',
      ageRange: '',
    })
    setImageFiles([])
    setVideoFile(null)
  }

  // ✅ live preview of split for the current form (per goat + lot)
  const priceNumber = Number(form.price || 0)
  const quantityNumber = Number(form.quantity || 0)
  const perGoatPreview = computePerGoatSplit(
    priceNumber,
    auction.revenueConfig
  )
  const lotPreview = computeLotSplit(
    { price: priceNumber, quantity: quantityNumber || 0 },
    auction
  )

  const handleSubmit = async e => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    setErr(null)
    try {
      if (!form.name.trim()) throw new Error('Name is required')
      if (!form.ageRange) throw new Error('Please select an age range')
      if (!form.price || Number(form.price) <= 0)
        throw new Error('Price must be > 0')
      if (form.quantity === '' || Number.isNaN(Number(form.quantity)))
        throw new Error('Quantity must be a number')

      const images = await Promise.all(imageFiles.map(uploadFile))
      const video = videoFile ? await uploadFile(videoFile) : undefined

      if (editingId) {
        // UPDATE existing goat
        const res = await fetch(`/api/products/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            price: Number(form.price),
            quantity: Number(form.quantity),
            images,
            ...(video ? { video } : {}),
            source: 'auction',
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Update failed')

        setList(prev =>
          prev.map(p => (p._id === editingId ? { ...p, ...data } : p))
        )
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
            images,
            ...(video ? { video } : {}),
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

  const startEdit = p => {
    setEditingId(p._id)
    setForm({
      name: p.name || '',
      description: p.description || '',
      price: String(p.price ?? ''),
      quantity: String(p.quantity ?? '0'),
      gender: p.gender || 'Buck',
      ageRange: p.ageRange || '',
    })
    setImageFiles([])
    setVideoFile(null)
    setMsg(null)
    setErr(null)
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
      setList(prev =>
        prev.map(p => (p._id === prod._id ? { ...p, sold: data.sold } : p))
      )
      setMsg(!prod.sold ? 'Goat archived.' : 'Goat unarchived.')
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async id => {
    if (!confirm('Permanently delete this goat from the auction?')) return
    setBusy(true)
    setErr(null)
    setMsg(null)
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
      <Head>
        <title>Admin • {auction.title}</title>
      </Head>
      <main className="container py-4">
        <h2 className="mb-3">{auction.title}</h2>

        {/* Global success / error messages */}
        {msg && <div className="alert alert-success">{msg}</div>}
        {err && <div className="alert alert-danger">{err}</div>}

        {/* Add/Edit goat form */}
        <section className="mt-3 mb-5">
          <h5 className="mb-3">
            {editingId
              ? 'Edit Goat in this Auction'
              : 'Add a Goat to this Auction'}
          </h5>

          <form
            onSubmit={handleSubmit}
            className="row g-3"
            encType="multipart/form-data"
          >
            <div className="col-md-6">
              <label className="form-label">Name</label>
              <input
                name="name"
                value={form.name}
                onChange={onChange}
                required
                className="form-control"
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Price (KSH)</label>
              <input
                type="number"
                name="price"
                value={form.price}
                onChange={onChange}
                required
                className="form-control"
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Quantity</label>
              <input
                type="number"
                name="quantity"
                min="0"
                value={form.quantity}
                onChange={onChange}
                required
                className="form-control"
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Gender</label>
              <select
                name="gender"
                value={form.gender}
                onChange={onChange}
                required
                className="form-select"
              >
                <option value="Buck">Buck</option>
                <option value="Doe">Doe</option>
              </select>
            </div>
            <div className="col-md-6">
              <label className="form-label">Age Range</label>
              <select
                name="ageRange"
                value={form.ageRange}
                onChange={onChange}
                required
                className="form-select"
              >
                <option value="">-- Select --</option>
                {AGE_RANGES.map(r => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-12">
              <label className="form-label">Description</label>
              <textarea
                name="description"
                rows={3}
                value={form.description}
                onChange={onChange}
                className="form-control"
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Images</label>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={onImages}
                className="form-control"
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Video (optional)</label>
              <input
                type="file"
                accept="video/*"
                onChange={onVideo}
                className="form-control"
              />
            </div>

            {/* ✅ Split preview */}
            <div className="col-12">
              <div className="alert alert-info small mb-0">
                <strong>Per goat split preview</strong>
                <br />
                Gross: KSh{' '}
                {perGoatPreview.gross.toLocaleString('en-KE')} &nbsp;|&nbsp;
                Farmer: KSh{' '}
                {perGoatPreview.farmerNet.toLocaleString('en-KE')} &nbsp;|&nbsp;
                County (11%): KSh{' '}
                {perGoatPreview.county.toLocaleString('en-KE')} &nbsp;|&nbsp;
                Platform (4%): KSh{' '}
                {perGoatPreview.platform.toLocaleString('en-KE')}
                {quantityNumber > 0 && (
                  <>
                    <br />
                    <strong>
                      Lot totals for {quantityNumber} goat
                      {quantityNumber > 1 ? 's' : ''}:
                    </strong>{' '}
                    Farmer: KSh{' '}
                    {lotPreview.totals.farmerNet.toLocaleString('en-KE')}{' '}
                    &nbsp;|&nbsp;
                    County: KSh{' '}
                    {lotPreview.totals.county.toLocaleString('en-KE')}{' '}
                    &nbsp;|&nbsp;
                    Platform: KSh{' '}
                    {lotPreview.totals.platform.toLocaleString('en-KE')}
                  </>
                )}
              </div>
            </div>

            <div className="col-12">
              <button className="btn btn-primary me-2" disabled={busy}>
                {busy
                  ? editingId
                    ? 'Updating…'
                    : 'Saving…'
                  : editingId
                  ? 'Update Goat'
                  : 'Add Goat'}
              </button>
              {editingId && !busy && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={resetForm}
                >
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

            const { perGoat, totals } = computeLotSplit(p, auction)

            return (
              <li
                key={p._id}
                className="list-group-item d-flex justify-content-between align-items-center"
              >
                <div>
                  <strong>{p.name}</strong> — KSH{' '}
                  {Number(p.price ?? 0).toLocaleString('en-KE')}
                  <div className="text-muted">
                    {p.gender} • {p.ageRange} • qty {p.quantity ?? 0}
                    {archived && (
                      <span className="ms-2 badge bg-secondary">
                        archived
                      </span>
                    )}
                  </div>
                  <div className="small text-muted mt-1">
                    Per goat: Farmer KSh{' '}
                    {perGoat.farmerNet.toLocaleString('en-KE')} &nbsp;|&nbsp;
                    County KSh {perGoat.county.toLocaleString('en-KE')}{' '}
                    &nbsp;|&nbsp;
                    Platform KSh {perGoat.platform.toLocaleString('en-KE')}
                  </div>
                  <div className="small text-muted">
                    Lot totals: Farmer KSh{' '}
                    {totals.farmerNet.toLocaleString('en-KE')} &nbsp;|&nbsp;
                    County KSh {totals.county.toLocaleString('en-KE')}{' '}
                    &nbsp;|&nbsp;
                    Platform KSh {totals.platform.toLocaleString('en-KE')}
                  </div>
                </div>
                <div className="btn-group">
                  <button
                    className="btn btn-sm btn-outline-primary"
                    onClick={() => startEdit(p)}
                  >
                    Edit
                  </button>
                  <button
                    className="btn btn-sm btn-outline-secondary"
                    disabled={busyId === p._id}
                    onClick={() => toggleArchive(p)}
                    title={
                      archived
                        ? 'Make visible & purchasable again'
                        : 'Hide from buyers'
                    }
                  >
                    {busyId === p._id ? 'Saving…' : toggleLabel}
                  </button>
                  <button
                    className="btn btn-sm btn-outline-danger"
                    onClick={() => handleDelete(p._id)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            )
          })}
          {!list.length && (
            <li className="list-group-item">None yet.</li>
          )}
        </ul>

        {/* ✅ Pending farmer photos below main list */}
        <PendingFarmerLots auctionId={auction._id} />
      </main>
    </>
  )
}

export async function getServerSideProps({ params }) {
  await dbConnect()
  const aDoc = await Auction.findById(params.id).lean()
  if (!aDoc) return { notFound: true }

  const pDocs = aDoc.items?.length
    ? await Product.find({
        _id: { $in: aDoc.items },
        source: 'auction',
      }).lean()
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
        revenueConfig: aDoc.revenueConfig || null, // ✅ pass config to UI
      },
      products,
    },
  }
}
