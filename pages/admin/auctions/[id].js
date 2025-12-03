// pages/admin/auctions/[id].js
import Head from 'next/head'
import { useState, useEffect } from 'react'
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'
import { computePerGoatSplit, computeLotSplit } from '../../../lib/revenue'

const AGE_RANGES = ['1-6 months', '7-12 months', '13-24 months', '25+ months']

// small helpers to avoid client-side crashes on bad numbers
const safeNumber = (v, fallback = 0) => {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : fallback
}

const safeMoney = (v) => safeNumber(v, 0).toLocaleString('en-KE')

// ------------------------------------------------------
// Pending farmer photos (with bulk approve)
// ------------------------------------------------------
function PendingFarmerLots({ auctionId }) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [items, setItems] = useState([])
  const [approvingId, setApprovingId] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])
  const [bulkApproving, setBulkApproving] = useState(false)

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
      // Clean up selection for items that no longer exist
      setSelectedIds((prev) =>
        prev.filter((id) => (data.items || []).some((it) => it._id === id))
      )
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

  const toggleSelect = (uploadId) => {
    setSelectedIds((prev) =>
      prev.includes(uploadId)
        ? prev.filter((id) => id !== uploadId)
        : [...prev, uploadId]
    )
  }

  const toggleSelectAllVisible = () => {
    if (!items.length) return
    if (selectedIds.length === items.length) {
      // all selected → clear
      setSelectedIds([])
    } else {
      setSelectedIds(items.map((it) => it._id))
    }
  }

  const handleApprove = async (
    productId,
    uploadId,
    meta = {},
    options = {}
  ) => {
    const { skipConfirm = false, silent = false, bulk = false } = options

    if (!productId || !uploadId) return

    if (!skipConfirm) {
      const ok = confirm(
        'Approve this photo and attach it to the lot?'
      )
      if (!ok) return
    }

    if (!bulk) {
      setApprovingId(uploadId)
    }

    try {
      const res = await fetch('/api/products/approve-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          uploadId,
          phone: meta.phone || null,
          imageUrl: meta.imageUrl || null,
          uploadedAt: meta.uploadedAt || null,
        }),
      })

      const text = await res.text()
      let data = null
      try {
        data = text ? JSON.parse(text) : null
      } catch {
        // non-JSON response – ignore parse errors
      }

      if (!res.ok) {
        const msg =
          (data && data.error) ||
          `Approval failed (status ${res.status})`
        throw new Error(msg)
      }

      // remove approved upload from local list
      setItems((prev) => prev.filter((p) => p._id !== uploadId))
      // also remove from current selection
      setSelectedIds((prev) => prev.filter((id) => id !== uploadId))
    } catch (err) {
      console.error(err)
      if (!silent) {
        alert(err.message || 'Approval failed')
      }
    } finally {
      if (!bulk) {
        setApprovingId(null)
      }
    }
  }

  const handleBulkApprove = async () => {
    if (!selectedIds.length) return

    const ok = confirm(
      `Approve ${selectedIds.length} photo(s) and attach them to the lots?`
    )
    if (!ok) return

    setBulkApproving(true)
    setApprovingId(null)

    try {
      // Approve each selected upload one by one
      for (const uploadId of selectedIds) {
        const item = items.find((it) => it._id === uploadId)
        if (!item) continue

        await handleApprove(item.productId, item._id, item, {
          skipConfirm: true,
          silent: true,
          bulk: true,
        })
      }
    } finally {
      setBulkApproving(false)
      setSelectedIds([])
      setApprovingId(null)
    }
  }

  return (
    <section className="mt-4">
      <h4>Pending farmer photos</h4>
      <p className="text-muted">
        These images were uploaded by farmers via the auction link and
        will be attached to the corresponding lot after you approve them.
      </p>

      {loading && <p>Loading pending photos…</p>}
      {error && <div className="alert alert-danger">{error}</div>}

      {!loading && !error && items.length === 0 && (
        <div className="alert alert-success">
          No pending farmer photos for this auction.
        </div>
      )}

      {!loading && items.length > 0 && (
        <>
          <div className="d-flex justify-content-between align-items-center mb-2">
            <div className="small text-muted">
              {selectedIds.length
                ? `${selectedIds.length} photo(s) selected`
                : 'Select photos to approve multiple at once.'}
            </div>
            <div>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary me-2"
                onClick={toggleSelectAllVisible}
                disabled={!items.length}
              >
                {selectedIds.length === items.length
                  ? 'Clear selection'
                  : 'Select all'}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-success"
                onClick={handleBulkApprove}
                disabled={bulkApproving || !selectedIds.length}
              >
                {bulkApproving
                  ? 'Approving selected…'
                  : 'Approve selected'}
              </button>
            </div>
          </div>

          <div className="row g-3">
            {items.map((item) => {
              const isSelected = selectedIds.includes(item._id)
              return (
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
                      <p className="card-text mb-2">
                        <strong>Farmer phone:</strong>{' '}
                        {item.phone || '—'}
                        <br />
                        <small className="text-muted">
                          Uploaded:{' '}
                          {item.uploadedAt
                            ? new Date(
                                item.uploadedAt
                              ).toLocaleString()
                            : '—'}
                        </small>
                      </p>
                      <div className="form-check">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id={`select-${item._id}`}
                          checked={isSelected}
                          onChange={() => toggleSelect(item._id)}
                        />
                        <label
                          className="form-check-label small"
                          htmlFor={`select-${item._id}`}
                        >
                          Select for bulk approval
                        </label>
                      </div>
                    </div>
                    <div className="card-footer bg-transparent border-top">
                      <button
                        className="btn btn-sm btn-success w-100"
                        onClick={() =>
                          handleApprove(
                            item.productId,
                            item._id,
                            item
                          )
                        }
                        disabled={
                          approvingId === item._id || bulkApproving
                        }
                      >
                        {approvingId === item._id
                          ? 'Approving…'
                          : 'Approve photo'}
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}

// ------------------------------------------------------
// Approved farmer photos (removable)
// ------------------------------------------------------
function ApprovedFarmerPhotos({ auctionId }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [removingId, setRemovingId] = useState(null)

  const fetchApproved = async () => {
    if (!auctionId) return
    setLoading(true)
    setError('')
    try {
      const res = await fetch(
        `/api/admin/auctions/${auctionId}/approved-photos`
      )
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load photos')
      setItems(data.items || [])
    } catch (err) {
      console.error(err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchApproved()
  }, [auctionId])

  const handleRemove = async (item) => {
    const ok = confirm(
      'Remove this photo from the auction page?'
    )
    if (!ok) return

    setRemovingId(item._id)
    try {
      const res = await fetch('/api/products/remove-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: item.productId,
          uploadId: item._id,
          imageUrl: item.imageUrl,   // <-- added so API can match by URL
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to remove photo')

      setItems((prev) => prev.filter((x) => x._id !== item._id))
    } catch (err) {
      console.error(err)
      alert(err.message || 'Failed to remove photo')
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <section className="mt-5">
      <h4>Approved farmer photos</h4>
      <p className="text-muted">
        These photos are currently visible on the auction page. You can
        remove them here if needed.
      </p>

      {loading && <p>Loading approved photos…</p>}
      {error && <div className="alert alert-danger">{error}</div>}

      {!loading && !error && items.length === 0 && (
        <div className="alert alert-secondary">
          There are no approved farmer photos for this auction.
        </div>
      )}

      {!loading && items.length > 0 && (
        <div className="row g-3">
          {items.map((item) => (
            <div className="col-md-4" key={item._id}>
              <div className="card h-100">
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    className="card-img-top"
                    alt="Approved goat"
                    style={{ objectFit: 'cover', maxHeight: 200 }}
                  />
                )}
                <div className="card-body">
                  <p className="card-text mb-1">
                    <strong>Farmer phone:</strong>{' '}
                    {item.phone || '—'}
                  </p>
                  <p className="card-text">
                    <small className="text-muted">
                      Uploaded:{' '}
                      {item.uploadedAt
                        ? new Date(
                            item.uploadedAt
                          ).toLocaleString()
                        : '—'}
                    </small>
                  </p>
                </div>
                <div className="card-footer bg-transparent border-top">
                  <button
                    className="btn btn-sm btn-outline-danger w-100"
                    onClick={() => handleRemove(item)}
                    disabled={removingId === item._id}
                  >
                    {removingId === item._id
                      ? 'Removing…'
                      : 'Remove from auction'}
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

// ------------------------------------------------------
// Farmer payout summary (NEW – uses safeNumber/safeMoney)
// ------------------------------------------------------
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
        setRows(data.summary || [])
        setTotals(data.grandTotals || null)
        setConfig(data.revenueConfig || null)
      } catch (err) {
        console.error(err)
        setError(err.message)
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

    rows.forEach((r) => {
      lines.push(
        [
          `"${(r.farmerName || '').replace(/"/g, '""')}"`,
          `"${(r.phone || '').replace(/"/g, '""')}"`,
          `"${(r.constituency || '').replace(/"/g, '""')}"`,
          `"${(r.ward || '').replace(/"/g, '""')}"`,
          safeNumber(r.totalGoats, 0),
          safeNumber(r.gross, 0),
          safeNumber(r.county, 0),
          safeNumber(r.platform, 0),
          safeNumber(r.farmerNet, 0),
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
          safeNumber(totals.goats, 0),
          safeNumber(totals.gross, 0),
          safeNumber(totals.county, 0),
          safeNumber(totals.platform, 0),
          safeNumber(totals.farmerNet, 0),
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
                  <td className="text-end">{safeNumber(r.totalGoats, 0)}</td>
                  <td className="text-end">{safeMoney(r.gross)}</td>
                  <td className="text-end">{safeMoney(r.county)}</td>
                  <td className="text-end">{safeMoney(r.platform)}</td>
                  <td className="text-end">{safeMoney(r.farmerNet)}</td>
                </tr>
              ))}
            </tbody>
            {totals && (
              <tfoot>
                <tr>
                  <th colSpan={4}>Totals</th>
                  <th className="text-end">{safeNumber(totals.goats, 0)}</th>
                  <th className="text-end">{safeMoney(totals.gross)}</th>
                  <th className="text-end">{safeMoney(totals.county)}</th>
                  <th className="text-end">{safeMoney(totals.platform)}</th>
                  <th className="text-end">{safeMoney(totals.farmerNet)}</th>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </section>
  )
}

// ------------------------------------------------------
// Main admin auction page (original logic)
// ------------------------------------------------------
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

  const onChange = (e) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }))
  const onImages = (e) => setImageFiles(Array.from(e.target.files || []))
  const onVideo = (e) => setVideoFile(e.target.files?.[0] || null)

  const uploadFile = async (file) => {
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

  // live preview of split for the current form (per goat + lot)
  const priceNumber = safeNumber(form.price, 0)
  const quantityNumber = safeNumber(form.quantity, 0)
  const perGoatPreview = computePerGoatSplit(
    priceNumber,
    auction.revenueConfig
  )
  const lotPreview = computeLotSplit(
    { price: priceNumber, quantity: quantityNumber || 0 },
    auction
  )

  const handleSubmit = async (e) => {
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

        setList((prev) =>
          prev.map((p) => (p._id === editingId ? { ...p, ...data } : p))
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
        setList((prev) => [data.product, ...prev])
        setMsg('Goat created and added to this auction.')
        resetForm()
      }
    } catch (e) {
      console.error(e)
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
    setImageFiles([])
    setVideoFile(null)
    setMsg(null)
    setErr(null)
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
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
      setList((prev) =>
        prev.map((p) => (p._id === prod._id ? { ...p, sold: data.sold } : p))
      )
      setMsg(!prod.sold ? 'Goat archived.' : 'Goat unarchived.')
    } catch (e) {
      console.error(e)
      setErr(e.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (id) => {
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
      setList((prev) => prev.filter((p) => p._id !== id))
      if (editingId === id) resetForm()
      setMsg('Goat deleted.')
    } catch (e) {
      console.error(e)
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
                {AGE_RANGES.map((r) => (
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

            {/* Split preview */}
            <div className="col-12">
              <div className="alert alert-info small mb-0">
                <strong>Per goat split preview</strong>
                <br />
                Gross: KSh {safeMoney(perGoatPreview.gross)} &nbsp;|&nbsp;
                Farmer: KSh {safeMoney(perGoatPreview.farmerNet)} &nbsp;|&nbsp;
                County (11%): KSh {safeMoney(perGoatPreview.county)} &nbsp;|&nbsp;
                Platform (4%): KSh {safeMoney(perGoatPreview.platform)}
                {quantityNumber > 0 && (
                  <>
                    <br />
                    <strong>
                      Lot totals for {quantityNumber} goat
                      {quantityNumber > 1 ? 's' : ''}:
                    </strong>{' '}
                    Farmer: KSh {safeMoney(lotPreview.totals.farmerNet)}{' '}
                    &nbsp;|&nbsp;
                    County: KSh {safeMoney(lotPreview.totals.county)}{' '}
                    &nbsp;|&nbsp;
                    Platform: KSh {safeMoney(lotPreview.totals.platform)}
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
          {list.map((p) => {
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
                  {safeMoney(p.price ?? 0)}
                  <div className="text-muted">
                    {p.gender} • {p.ageRange} • qty {p.quantity ?? 0}
                    {archived && (
                      <span className="ms-2 badge bg-secondary">
                        archived
                      </span>
                    )}
                  </div>
                  <div className="small text-muted mt-1">
                    Per goat: Farmer KSh {safeMoney(perGoat.farmerNet)}{' '}
                    &nbsp;|&nbsp;
                    County KSh {safeMoney(perGoat.county)} &nbsp;|&nbsp;
                    Platform KSh {safeMoney(perGoat.platform)}
                  </div>
                  <div className="small text-muted">
                    Lot totals: Farmer KSh {safeMoney(totals.farmerNet)}{' '}
                    &nbsp;|&nbsp;
                    County KSh {safeMoney(totals.county)} &nbsp;|&nbsp;
                    Platform KSh {safeMoney(totals.platform)}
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

        {/* NEW: payout summary for sold goats */}
        <FarmerPayoutSummary auctionId={auction._id} />

        {/* Pending farmer photos */}
        <PendingFarmerLots auctionId={auction._id} />

        {/* Approved farmer photos (with remove control) */}
        <ApprovedFarmerPhotos auctionId={auction._id} />
      </main>
    </>
  )
}

// ------------------------------------------------------
// SSR
// ------------------------------------------------------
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

  const products = pDocs.map((p) => ({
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
        revenueConfig: aDoc.revenueConfig || null, // pass config to UI
      },
      products,
    },
  }
}
