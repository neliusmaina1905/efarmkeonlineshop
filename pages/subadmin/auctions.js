// pages/subadmin/auctions.js
import { useState } from 'react'
import Head from 'next/head'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../api/auth/[...nextauth]'
import dbConnect from '../../lib/mongodb'
import Auction from '../../models/Auction'

const AGE_RANGES = ['1-6 months', '7-12 months', '13-24 months', '25+ months']

export default function SubadminAuctions({ auctions }) {
  const [selectedAuction, setSelectedAuction] = useState(
    auctions[0]?._id || ''
  )

  const [form, setForm] = useState({
    farmerName: '',
    farmerPhone: '',
    farmerConstituency: '',
    farmerWard: '',
    farmerGoatCount: '',
  })

  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')

  const onChange = (e) => {
    const { name, value } = e.target
    setForm((f) => ({ ...f, [name]: value }))
  }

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

    try {
      const goatCount = Number(form.farmerGoatCount || 1)

      // We still have to send the product fields the API expects,
      // but they are auto-derived / generic and hidden from the UI.
      const payload = {
        name: `${form.farmerName || 'Farmer'} batch`,
        price: 0,
        quantity: goatCount,
        gender: 'Buck',
        ageRange: AGE_RANGES[0],
        description: `Batch recorded by field officer for ${form.farmerName || 'farmer'}.`,
        images: [],

        farmerName: form.farmerName,
        farmerPhone: form.farmerPhone,
        farmerConstituency: form.farmerConstituency,
        farmerWard: form.farmerWard,
        farmerGoatCount: goatCount,
      }

      const res = await fetch(`/api/auctions/${selectedAuction}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save entry')
      }

      setSuccess('Farmer entry recorded successfully.')
      setForm({
        farmerName: '',
        farmerPhone: '',
        farmerConstituency: '',
        farmerWard: '',
        farmerGoatCount: '',
      })
    } catch (err) {
      console.error(err)
      setError(err.message || 'Server error, please try again.')
    } finally {
      setSaving(false)
    }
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
              name="farmerConstituency"
              value={form.farmerConstituency}
              onChange={onChange}
              className="form-control"
              required
            />
          </div>

          <div className="col-md-6">
            <label className="form-label">Ward</label>
            <input
              name="farmerWard"
              value={form.farmerWard}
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
              name="farmerGoatCount"
              value={form.farmerGoatCount}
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
