// pages/subadmins/auctions.js
import { useState, useEffect } from 'react'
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

  // farmers list + loading flag
  const [farmers, setFarmers] = useState([])
  const [loadingFarmers, setLoadingFarmers] = useState(false)

  const onChange = (e) => {
    const { name, value } = e.target
    setForm((f) => ({ ...f, [name]: value }))
  }

  // load farmers for an auction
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
      await loadFarmers(selectedAuction)
    } catch (err) {
      console.error(err)
      setError(err.message || 'Server error, please try again.')
    } finally {
      setSaving(false)
    }
  }

  // retract/remove a farmer entry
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

  // NEW: open PDF export in a new tab
  function handleExportPdf() {
    if (!selectedAuction) return
    if (typeof window === 'undefined') return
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

        {/* Farmers list with Retract actions + Export PDF */}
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
                  <th>Goats</th>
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
