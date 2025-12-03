// pages/admin/auctions/[id].js
import Head from 'next/head'
import { useState, useEffect } from 'react'
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'
import { computePerGoatSplit, computeLotSplit } from '../../../lib/revenue'

const AGE_RANGES = ['1-6 months', '7-12 months', '13-24 months', '25+ months']

// ---------- helpers ----------
function toNumber(value, fallback = 0) {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : fallback
}

function fmtMoney(value) {
  const n = toNumber(value, 0)
  return n.toLocaleString('en-KE')
}

// -----------------------------------------------------
// Pending farmer photos
// -----------------------------------------------------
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
        throw new Error(data.error || 'Failed to load pending photos')
      }
      setItems(Array.isArray(data.items) ? data.items : [])
    } catch (err) {
      console.error(err)
      setError(err.message || 'Error loading pending photos')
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
    if (!confirm('Approve this photo and attach it to the lot?')) return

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
      setItems(prev => prev.filter(p => p._id !== uploadId))
    } catch (err) {
      console.error(err)
      alert(err.message || 'Error approving photo')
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
                    {approvingId === item._id ? 'Approving…' : 'Approve photo'}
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

// -----------------------------------------------------
// Farmer payout summary
// -----------------------------------------------------
function FarmerPayoutSummary({ auctionId }) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rows, setRows] = useState([])
  const [totals, setTotals] = useState(null)
  const [config, setConfig] = useState(null)

  useEffect(() => {
    if (!auctionId) return
    const run = async () => {
      setLoading(true)
      setError('')
      try {
        const res = await fetch(
          `/api/admin/auctions/${auctionId}/farmer-payouts`
        )
        const data = await res.json()
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load payout summary')
        }
        setRows(Array.isArray(data.summary) ? data.summary : [])
        setTotals(data.grandTotals || null)
        setConfig(data.revenueConfig || null)
      } catch (err) {
        console.error(err)
        setError(err.message || 'Error loading payout summary')
      } finally {
        setLoading(false)
      }
    }
    run()
  }, [auctionId])

  const handleDownloadCsv = () => {
    if (!rows.length) return

    const header = [
      'Farmer Name',
      'Phone',
      'Constituency',
      'Ward',
      'Total Goats',
      'Gross',
      'County',
      'Platform',
      'Farmer Net',
    ]

    const lines = [header.join(',')]

    rows.forEach(r => {
      lines.push(
        [
          `"${(r.farmerName || '').replace(/"/g, '""')}"`,
          `"${(r.phone || '').replace(/"/g, '""')}"`,
          `"${(r.constituency || '').replace(/"/g, '""')}"`,
          `"${(r.ward || '').replace(/"/g, '""')}"`,
          toNumber(r.totalGoats, 0),
          toNumber(r.gross, 0),
          toNumber(r.county, 0),
          toNumber(r.platform, 0),
          toNumber(r.farmerNet, 0),
        ].join(',')
      )
    })

    if (totals) {
      lines.push(
        [
          '"TOTALS"',
          '',
          '',
          '',
          toNumber(totals.goats, 0),
          toNumber(totals.gross, 0),
          toNumber(totals.county, 0),
          toNumber(totals.platform, 0),
          toNumber(totals.farmerNet, 0),
        ].join(',')
      )
    }

    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `auction-${auctionId}-farmer-payouts.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const countyLabel =
    config?.county?.type === 'percent'
      ? `${config.county.value || 0}%`
      : `KSh ${config?.county?.value || 0} per goat`

  const platformLabel =
    config?.platform?.type === 'percent'
      ? `${config.platform.value || 0}%`
      : `KSh ${config?.platform?.value || 0} per goat`

  return (
    <section className="mt-5">
      <div className="d-flex justify-content-between align-items-center mb-2">
        <h4 className="mb-0">Farmer payout summary</h4>
        {rows.length > 0 && (
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={handleDownloadCsv}
          >
            Download CSV
          </button>
        )}
      </div>

      {config && (
        <p className="text-muted small mb-2">
          Revenue split:&nbsp;
          <strong>County:</strong> {countyLabel} &nbsp;|&nbsp;
          <strong>Platform:</strong> {platformLabel} &nbsp;|&nbsp;
          <strong>Farmer:</strong> remainder
        </p>
      )}

      {loading && <p>Calculating payouts…</p>}
      {error && <div className="alert alert-danger">{error}</div>}

      {!loading && !error && rows.length === 0 && (
        <div className="alert alert-info">
          No sold goats with farmer data yet for this auction.
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <div className="table-responsive">
          <table className="table table-sm table-striped align-middle">
            <thead>
              <tr>
                <th>Farmer</th>
                <th>Phone</th>
                <th>Constituency</th>
                <th>Ward</th>
                <th className="text-end">Goats</th>
                <th className="text-end">Gross (KSh)</th>
                <th className="text-end">County (KSh)</th>
                <th className="text-end">Platform (KSh)</th>
                <th className="text-end">Farmer Net (KSh)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={idx}>
                  <td>{r.farmerName}</td>
                  <td>{r.phone}</td>
                  <td>{r.constituency}</td>
                  <td>{r.ward}</td>
                  <td className="text-end">{toNumber(r.totalGoats, 0)}</td>
                  <td className="text-end">{fmtMoney(r.gross)}</td>
                  <td className="text-end">{fmtMoney(r.county)}</td>
                  <td className="text-end">{fmtMoney(r.platform)}</td>
                  <td className="text-end">{fmtMoney(r.farmerNet)}</td>
                </tr>
              ))}
            </tbody>
            {totals && (
              <tfoot>
                <tr>
                  <th colSpan={4}>Totals</th>
                  <th className="text-end">{toNumber(totals.goats, 0)}</th>
                  <th className="text-end">{fmtMoney(totals.gross)}</th>
                  <th className="text-end">{fmtMoney(totals.county)}</th>
                  <th className="text-end">{fmtMoney(totals.platform)}</th>
                  <th className="text-end">{fmtMoney(totals.farmerNet)}</th>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </section>
  )
}

// -----------------------------------------------------
// Main page
// -----------------------------------------------------
export default function AdminAuctionDetail({ auction, products }) {
  const [list, setList] = useState(Array.isArray(products) ? products : [])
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

  const priceNumber = toNumber(form.price, 0)
  const quantityNumber = toNumber(form.quantity, 0)
  const perGoatPreview = computePerGoatSplit(
    priceNumber,
    auction.revenueConfig
  )
  const lotPreview = computeLotSplit(
    { price: priceNumber, quantity: quantityNumber },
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
      if (!form.price || toNumber(form.price) <= 0)
        throw new Error('Price must be > 0')
      if (form.quantity === '' || Number.isNaN(Number(form.quantity)))
        throw new Error('Quantity must be a number')

      const images = await Promise.all(imageFiles.map(uploadFile))
      const video = videoFile ? await uploadFile(videoFile) : undefined

      if (editingId) {
        const res = await fetch(`/api/products/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            price: priceNumber,
            quantity: quantityNumber,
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
        const res = await fetch(`/api/auctions/${auction._id}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            price: priceNumber,
            quantity: quantityNumber,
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
      console.error(e)
      setErr(e.message || 'Error saving goat')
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
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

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
      console.error(e)
      setErr(e.message || 'Error updating goat')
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
      console.error(e)
      setErr(e.message || 'Error deleting goat')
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
            {/* form fields same as before ... */}
            {/* ... (keep exactly as in previous message, using form handlers) */}

            {/* Split preview */}
            <div className="col-12">
              <div className="alert alert-info small mb-0">
                <strong>Per goat split preview</strong>
                <br />
                Gross: KSh {fmtMoney(perGoatPreview.gross)} &nbsp;|&nbsp;
                Farmer: KSh {fmtMoney(perGoatPreview.farmerNet)} &nbsp;|&nbsp;
                County: KSh {fmtMoney(perGoatPreview.county)} &nbsp;|&nbsp;
                Platform: KSh {fmtMoney(perGoatPreview.platform)}
                {quantityNumber > 0 && (
                  <>
                    <br />
                    <strong>
                      Lot totals for {quantityNumber} goat
                      {quantityNumber > 1 ? 's' : ''}:
                    </strong>{' '}
                    Farmer: KSh {fmtMoney(lotPreview.totals.farmerNet)} &nbsp;|&nbsp;
                    County: KSh {fmtMoney(lotPreview.totals.county)} &nbsp;|&nbsp;
                    Platform: KSh {fmtMoney(lotPreview.totals.platform)}
                  </>
                )}
              </div>
            </div>

            {/* submit buttons same as before */}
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
                  <strong>{p.name}</strong> — KSH {fmtMoney(p.price)}
                  <div className="text-muted">
                    {p.gender} • {p.ageRange} • qty {toNumber(p.quantity, 0)}
                    {archived && (
                      <span className="ms-2 badge bg-secondary">archived</span>
                    )}
                  </div>
                  <div className="small text-muted mt-1">
                    Per goat: Farmer KSh {fmtMoney(perGoat.farmerNet)} &nbsp;|&nbsp;
                    County KSh {fmtMoney(perGoat.county)} &nbsp;|&nbsp;
                    Platform KSh {fmtMoney(perGoat.platform)}
                  </div>
                  <div className="small text-muted">
                    Lot totals: Farmer KSh {fmtMoney(totals.farmerNet)} &nbsp;|&nbsp;
                    County KSh {fmtMoney(totals.county)} &nbsp;|&nbsp;
                    Platform KSh {fmtMoney(totals.platform)}
                  </div>
                </div>
                {/* buttons as before */}
              </li>
            )
          })}
          {!list.length && <li className="list-group-item">None yet.</li>}
        </ul>

        {/* Payouts + pending photos */}
        <FarmerPayoutSummary auctionId={auction._id} />
        <PendingFarmerLots auctionId={auction._id} />
      </main>
    </>
  )
}

// -----------------------------------------------------
// SSR
// -----------------------------------------------------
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
    name: p.name || '',
    price: toNumber(p.price, 0),
    quantity: toNumber(p.quantity, 0),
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
        revenueConfig: aDoc.revenueConfig || null,
      },
      products,
    },
  }
}
