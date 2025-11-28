// pages/subadmins/auctions.js
import { useState, useEffect, useRef } from 'react'
import Head from 'next/head'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../api/auth/[...nextauth]'
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'

export default function SubadminAuctions({ auctions }) {
  const [selectedAuction, setSelectedAuction] = useState(
    auctions[0]?._id || ''
  )

  const [form, setForm] = useState({
    farmerName: '',
    farmerPhone: '',
    constituency: '',
    ward: '',
    goatsSupplied: '',
    pricePerGoat: '',
  })

  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')

  // Farmers list + loading flag
  const [farmers, setFarmers] = useState([])
  const [loadingFarmers, setLoadingFarmers] = useState(false)

  // Signature canvas refs
  const canvasRef = useRef(null)
  const drawingRef = useRef(false)

  const onChange = (e) => {
    const { name, value } = e.target
    setForm((f) => ({ ...f, [name]: value }))
  }

  // --- signature helpers ---------------------------------------------------
  function getCanvasPos(e) {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    const isTouch = e.touches && e.touches[0]
    const clientX = isTouch ? e.touches[0].clientX : e.clientX
    const clientY = isTouch ? e.touches[0].clientY : e.clientY
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    }
  }

  function handlePointerDown(e) {
    e.preventDefault()
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const { x, y } = getCanvasPos(e)
    ctx.strokeStyle = '#000000'
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x, y)
    drawingRef.current = true
  }

  function handlePointerMove(e) {
    if (!drawingRef.current) return
    e.preventDefault()
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const { x, y } = getCanvasPos(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  function handlePointerUp(e) {
    if (!drawingRef.current) return
    e.preventDefault()
    drawingRef.current = false
  }

  function clearSignature() {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
  }

  // --- load farmers for an auction ----------------------------------------
  async function loadFarmers(auctionId) {
    if (!auctionId) return
    try {
      setLoadingFarmers(true)
      const res = await fetch(`/api/subadmins/auctions/${auctionId}/farmers`)
      if (!res.ok) return
      const data = await res.json()
      if (data && Array.isArray(data.farmers)) {
        setFarmers(data.farmers)
      }
    } catch (err) {
      console.error('Failed to load farmers', err)
    } finally {
      setLoadingFarmers(false)
    }
  }

  // Load farmers when auction changes or after a successful add
  useEffect(() => {
    loadFarmers(selectedAuction)
  }, [selectedAuction, success])

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setSuccess('')
    setError('')

    if (!selectedAuction) {
      setError('Please select an auction.')
      setSaving(false)
      return
    }

    const goats = Number(form.goatsSupplied)
    const price = Number(form.pricePerGoat)

    if (!goats || goats < 1) {
      setError('Number of goats supplied must be at least 1.')
      setSaving(false)
      return
    }

    if (!price || price <= 0) {
      setError('Price per goat must be greater than 0.')
      setSaving(false)
      return
    }

    // capture signature from canvas
    let signatureDataUrl = ''
    if (canvasRef.current) {
      try {
        signatureDataUrl = canvasRef.current.toDataURL('image/png')
      } catch (err) {
        console.error('Signature capture failed', err)
      }
    }

    try {
      const res = await fetch(
        `/api/subadmins/auctions/${selectedAuction}/farmers`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            farmerName: form.farmerName,
            farmerPhone: form.farmerPhone,
            constituency: form.constituency,
            ward: form.ward,
            goatsSupplied: goats,
            pricePerGoat: price,
            signature: signatureDataUrl, // 👈 send signature
          }),
        }
      )

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save entry')
      }

      setSuccess('Farmer entry recorded successfully.')
      setForm({
        farmerName: '',
        farmerPhone: '',
        constituency: '',
        ward: '',
        goatsSupplied: '',
        pricePerGoat: '',
      })
      clearSignature()
      await loadFarmers(selectedAuction)
    } catch (err) {
      console.error(err)
      setError(err.message || 'Server error, please try again.')
    } finally {
      setSaving(false)
    }
  }

  // Retract/remove a farmer entry
  async function handleRetract(index) {
    if (!selectedAuction) return
    if (!window.confirm('Remove this farmer entry?')) return

    setError('')
    setSuccess('')

    try {
      const res = await fetch(
        `/api/subadmins/auctions/${selectedAuction}/farmers`,
        {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ index }),
        }
      )

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to remove entry')
      }

      setSuccess('Farmer entry removed.')
      await loadFarmers(selectedAuction)
    } catch (err) {
      console.error(err)
      setError(err.message || 'Server error, please try again.')
    }
  }

  function handleExportPdf() {
    if (!selectedAuction) return
    window.open(
      `/api/subadmins/auctions/${selectedAuction}/farmers-pdf`,
      '_blank'
    )
  }

  return (
    <>
      <Head>
        <title>Field / Sub-admin • Auctions</title>
      </Head>

      <nav className="navbar navbar-expand-lg" style={{ backgroundColor: '#001f3f' }}>
        <div className="container-fluid">
          <a href="/" className="navbar-brand text-white">
            EfarmerKE
          </a>
          <span className="navbar-text text-white">
            &nbsp; Field / Sub-admin Panel
          </span>
        </div>
      </nav>

      <main className="container py-4" style={{ maxWidth: 900 }}>
        <h2 className="mb-4">Record Farmers for Auction</h2>

        <div className="mb-4">
          <label className="form-label fw-bold">Select Auction</label>
          <select
            className="form-select"
            value={selectedAuction}
            onChange={(e) => setSelectedAuction(e.target.value)}
          >
            {auctions.length === 0 && (
              <option value="">No auctions available</option>
            )}
            {auctions.map((a) => (
              <option key={a._id} value={a._id}>
                {a.title} — {a.location}{' '}
                {a.startTime
                  ? `(${new Date(a.startTime).toLocaleString()})`
                  : ''}
              </option>
            ))}
          </select>
        </div>

        {error && <div className="alert alert-danger">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        <h4 className="mt-4 mb-3">Farmer Details</h4>

        <form onSubmit={handleSubmit} className="row g-3">
          <div className="col-md-6">
            <label className="form-label">Farmer Name</label>
            <input
              name="farmerName"
              value={form.farmerName}
              onChange={onChange}
              className="form-control"
              required
            />
          </div>

          <div className="col-md-6">
            <label className="form-label">Farmer Phone</label>
            <input
              name="farmerPhone"
              value={form.farmerPhone}
              onChange={onChange}
              className="form-control"
              required
            />
          </div>

          <div className="col-md-6">
            <label className="form-label">Constituency</label>
            <input
              name="constituency"
              value={form.constituency}
              onChange={onChange}
              className="form-control"
              required
            />
          </div>

          <div className="col-md-6">
            <label className="form-label">Ward</label>
            <input
              name="ward"
              value={form.ward}
              onChange={onChange}
              className="form-control"
              required
            />
          </div>

          <div className="col-md-4">
            <label className="form-label">Number of Goats Supplied</label>
            <input
              type="number"
              min="1"
              name="goatsSupplied"
              value={form.goatsSupplied}
              onChange={onChange}
              className="form-control"
              required
            />
          </div>

          <div className="col-md-4">
            <label className="form-label">Price per goat (KSH)</label>
            <input
              type="number"
              min="1"
              name="pricePerGoat"
              value={form.pricePerGoat}
              onChange={onChange}
              className="form-control"
              required
            />
          </div>

          {/* Signature capture */}
          <div className="col-12">
            <label className="form-label">Farmer Signature</label>
            <p className="text-muted small mb-1">
              Ask the farmer to sign in the box below using their finger or mouse.
            </p>
            <div
              style={{
                border: '1px solid #ccc',
                borderRadius: 4,
                width: '100%',
                maxWidth: 420,
              }}
            >
              <canvas
                ref={canvasRef}
                width={400}
                height={150}
                style={{ width: '100%', height: '150px', touchAction: 'none' }}
                onMouseDown={handlePointerDown}
                onMouseMove={handlePointerMove}
                onMouseUp={handlePointerUp}
                onMouseLeave={handlePointerUp}
                onTouchStart={handlePointerDown}
                onTouchMove={handlePointerMove}
                onTouchEnd={handlePointerUp}
              />
            </div>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary mt-2"
              onClick={clearSignature}
            >
              Clear Signature
            </button>
          </div>

          <div className="col-12">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving || !selectedAuction}
            >
              {saving ? 'Saving…' : 'Save Entry'}
            </button>
          </div>
        </form>

        {/* Farmers list with Retract actions */}
        <div className="d-flex align-items-center mt-5 mb-3">
          <h4 className="mb-0">Farmers Recorded for this Auction</h4>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary ms-auto"
            onClick={handleExportPdf}
            disabled={!selectedAuction || farmers.length === 0}
          >
            Export as PDF
          </button>
        </div>

        {loadingFarmers && <p>Loading farmers…</p>}

        {!loadingFarmers && farmers.length === 0 && (
          <p className="text-muted">No farmers recorded yet.</p>
        )}

        {farmers.length > 0 && (
          <div className="table-responsive">
            <table className="table table-sm align-middle">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Constituency</th>
                  <th>Ward</th>
                  <th>No of Goats</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {farmers.map((f) => (
                  <tr key={f.index}>
                    <td>{f.index + 1}</td>
                    <td>{f.name}</td>
                    <td>{f.phone}</td>
                    <td>{f.constituency}</td>
                    <td>{f.ward}</td>
                    <td>{f.goatsSupplied}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => handleRetract(f.index)}
                      >
                        Retract
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  )
}

// Protect route & load auctions
export async function getServerSideProps(ctx) {
  const session = await getServerSession(ctx.req, ctx.res, authOptions)

  if (!session) {
    return {
      redirect: {
        destination: '/auth/signin',
        permanent: false,
      },
    }
  }

  const role = session.user?.role || 'user'
  if (role !== 'subadmin' && role !== 'admin') {
    return {
      redirect: {
        destination: '/',
        permanent: false,
      },
    }
  }

  await dbConnect()
  const docs = await Auction.find({}).sort({ startTime: 1 }).lean()

  const auctions = docs.map((a) => ({
    _id: a._id.toString(),
    title: a.title || 'Untitled auction',
    location: a.location || '',
    startTime: a.startTime ? a.startTime.toISOString() : null,
  }))

  return {
    props: { auctions },
  }
}
