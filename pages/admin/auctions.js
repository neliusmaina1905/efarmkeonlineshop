// pages/admin/auctions.js
import { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import Link from 'next/link'

export default function AdminAuctions() {
  const router = useRouter()

  const [auctions, setAuctions] = useState([])
  const [loading, setLoading]   = useState(true)

  // Auction form state (for inline edit/create)
  const [form, setForm] = useState({
    title: '', description: '', location: '',
    startTime: '', endTime: '', reservePrice: ''
  })
  const [editingId, setEditingId] = useState(null)

  // feedback
  const [saving, setSaving]     = useState(false)
  const [error, setError]       = useState(null)
  const [success, setSuccess]   = useState(null)

  // NEW: invite sub-admin state
  const [inviteEmail, setInviteEmail]     = useState('')
  const [inviteLink, setInviteLink]       = useState('')
  const [inviteError, setInviteError]     = useState('')
  const [inviteLoading, setInviteLoading] = useState(false)

  useEffect(() => {
    fetchAuctions()
  }, [])

  async function fetchAuctions() {
    setLoading(true)
    try {
      const res = await fetch('/api/auctions')
      const data = await res.json()
      setAuctions(data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  async function fetchAuctionById(id) {
    try {
      const res = await fetch(`/api/auctions/${id}`)
      if (!res.ok) throw new Error('Could not load auction')
      const a = await res.json()
      setForm({
        title: a.title,
        description: a.description || '',
        location: a.location || '',
        startTime: a.startTime.slice(0,16),
        endTime: a.endTime.slice(0,16),
        reservePrice: a.reservePrice.toString(),
      })
    } catch (err) {
      console.error(err)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true); setError(null); setSuccess(null)

    const payload = {
      ...form,
      reservePrice: Number(form.reservePrice),
      items: [] // items are managed on the detail page
    }
    const isEdit = Boolean(editingId)
    const url    = isEdit ? `/api/auctions/${editingId}` : '/api/auctions'
    const method = isEdit ? 'PUT' : 'POST'

    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const txt = await res.text()
        throw new Error(txt || res.statusText)
      }
      setSuccess(isEdit ? 'Auction updated!' : 'Auction created!')
      setEditingId(null)
      setForm({ title:'', description:'', location:'', startTime:'', endTime:'', reservePrice:'' })
      fetchAuctions()
    } catch (err) {
      console.error(err)
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function startEdit(a) {
    setEditingId(a._id)
    fetchAuctionById(a._id)
    setError(null); setSuccess(null)
  }

  function manageAuction(a) {
    router.push(`/admin/auctions/${a._id}`)
  }

  async function handleDelete(id) {
    if (!confirm('Delete this auction?')) return
    try {
      const res = await fetch(`/api/auctions/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(await res.text() || res.statusText)
      setAuctions(prev => prev.filter(x => x._id !== id))
    } catch (err) {
      alert(`Delete failed: ${err.message}`)
    }
  }

  // NEW: invite handler
  async function handleInvite(e) {
    e.preventDefault()
    setInviteError('')
    setInviteLink('')
    if (!inviteEmail.trim()) {
      setInviteError('Email is required.')
      return
    }

    setInviteLoading(true)
    try {
      const res = await fetch('/api/subadmins/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail.trim() }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create invite')
      }
      setInviteLink(data.inviteUrl)
    } catch (err) {
      console.error(err)
      setInviteError(err.message)
    } finally {
      setInviteLoading(false)
    }
  }

  if (loading) return <p>Loading auctions…</p>

  return (
    <>
      <Head>
        <title>Admin • Auctions</title>
        <link
          href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css"
          rel="stylesheet"
        />
      </Head>

      <main className="container py-5">
        <h2 className="mb-4">Auctions</h2>

        {/* NEW: Invite Sub-admin card */}
        <section className="mb-4">
          <div className="card">
            <div className="card-body">
              <h5 className="card-title mb-3">Invite Sub-admin</h5>
              <p className="text-muted">
                Generate a signup link you can share via WhatsApp, SMS, or email.  
                The invited user will register as a <strong>Field / Sub-admin</strong>
                and then access the auction entry pages.
              </p>

              <form onSubmit={handleInvite} className="row g-3">
                <div className="col-md-6">
                  <label className="form-label">Sub-admin email</label>
                  <input
                    type="email"
                    className="form-control"
                    value={inviteEmail}
                    onChange={e => setInviteEmail(e.target.value)}
                    placeholder="field.agent@example.com"
                    required
                  />
                </div>
                <div className="col-md-3 d-flex align-items-end">
                  <button
                    type="submit"
                    className="btn btn-outline-primary"
                    disabled={inviteLoading}
                  >
                    {inviteLoading ? 'Generating…' : 'Generate Invite Link'}
                  </button>
                </div>
              </form>

              {inviteError && (
                <div className="alert alert-danger mt-3">{inviteError}</div>
              )}

              {inviteLink && (
                <div className="alert alert-success mt-3">
                  <div className="fw-bold mb-1">Invite link generated:</div>
                  <div className="small mb-2">
                    <a href={inviteLink} target="_blank" rel="noreferrer">
                      {inviteLink}
                    </a>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => navigator.clipboard?.writeText(inviteLink)}
                  >
                    Copy link
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Inline create/edit form for auctions */}
        <form onSubmit={handleSubmit} className="mb-5">
          {error && <div className="alert alert-danger">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}
          <div className="row g-3">
            <div className="col-md-6">
              <input
                type="text"
                className="form-control"
                placeholder="Title"
                value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-6">
              <input
                type="text"
                className="form-control"
                placeholder="Location"
                value={form.location}
                onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
              />
            </div>
            <div className="col-md-6">
              <input
                type="datetime-local"
                className="form-control"
                value={form.startTime}
                onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-6">
              <input
                type="datetime-local"
                className="form-control"
                value={form.endTime}
                onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-4">
              <input
                type="number"
                className="form-control"
                placeholder="Reserve Price"
                value={form.reservePrice}
                onChange={e => setForm(f => ({ ...f, reservePrice: e.target.value }))}
              />
            </div>
            <div className="col-12">
              <button
                type="submit"
                className="btn btn-primary me-2"
                disabled={saving}
              >
                {saving
                  ? editingId ? 'Updating…' : 'Creating…'
                  : editingId ? 'Update Auction' : 'Create Auction'}
              </button>
              {editingId && !saving && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => {
                    setEditingId(null)
                    setForm({ title:'', description:'', location:'', startTime:'', endTime:'', reservePrice:'' })
                    setError(null); setSuccess(null)
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </form>

        {/* Auctions table with Edit, Manage & Delete */}
        <div className="table-responsive">
          <table className="table table-striped align-middle">
            <thead className="table-dark">
              <tr>
                <th>Title</th>
                <th>Starts</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {auctions.length > 0 ? auctions.map(a => (
                <tr key={a._id}>
                  <td>{a.title}</td>
                  <td>{new Date(a.startTime).toLocaleString()}</td>
                  <td>
                    <button
                      className="btn btn-sm btn-outline-primary me-2"
                      onClick={() => startEdit(a)}
                    >
                      Edit
                    </button>
                    <button
                      className="btn btn-sm btn-outline-secondary me-2"
                      onClick={() => manageAuction(a)}
                    >
                      Manage
                    </button>
                    <button
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => handleDelete(a._id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={3} className="text-center">
                    No auctions found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>
    </>
  )
}
