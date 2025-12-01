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

  // Invite sub-admin state
  const [inviteEmail, setInviteEmail]     = useState('')
  const [inviteLink, setInviteLink]       = useState('')
  const [inviteError, setInviteError]     = useState('')
  const [inviteLoading, setInviteLoading] = useState(false)

  // NEW: farmer upload link state
  const [linkAuction, setLinkAuction]           = useState(null)
  const [farmerName, setFarmerName]             = useState('')
  const [farmerPhone, setFarmerPhone]           = useState('')
  const [farmerUploadLink, setFarmerUploadLink] = useState('')
  const [farmerLinkError, setFarmerLinkError]   = useState('')
  const [farmerLinkLoading, setFarmerLinkLoading] = useState(false)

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
      setForm({
        title:'', description:'', location:'',
        startTime:'', endTime:'', reservePrice:''
      })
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

  // Invite handler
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

  // NEW: start generating farmer link for a specific auction
  function openFarmerLink(a) {
    setLinkAuction(a)
    setFarmerName('')
    setFarmerPhone('')
    setFarmerUploadLink('')
    setFarmerLinkError('')
  }

  // NEW: handle farmer link generation
  async function handleFarmerLink(e) {
    e.preventDefault()
    setFarmerLinkError('')
    setFarmerUploadLink('')

    if (!linkAuction) {
      setFarmerLinkError('Select an auction first.')
      return
    }
    if (!farmerPhone.trim()) {
      setFarmerLinkError('Farmer phone number is required.')
      return
    }

    setFarmerLinkLoading(true)
    try {
      const res = await fetch(`/api/auctions/${linkAuction._id}/farmer-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          farmerName: farmerName.trim(),
          phone:      farmerPhone.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate link')
      }
      setFarmerUploadLink(data.uploadUrl)
    } catch (err) {
      console.error(err)
      setFarmerLinkError(err.message)
    } finally {
      setFarmerLinkLoading(false)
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

        {/* Invite Sub-admin card */}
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

        {/* NEW: Farmer upload link generator */}
        <section className="mb-4">
          <div className="card">
            <div className="card-body">
              <h5 className="card-title mb-3">Farmer Upload Links</h5>
              <p className="text-muted mb-2">
                Generate a link for a specific auction and farmer. When the farmer opens
                the link, they will be asked to enter their phone number. Only the phone
                number you pre-fill here will be accepted.
              </p>
              <p className="text-muted mb-3">
                Farmers should upload <strong>one clear picture per goat (one lot)</strong>.
                Group photos with many goats in one image should be avoided so that each
                animal appears as its own online lot for buyers.
              </p>

              { !linkAuction && (
                <div className="alert alert-info py-2 mb-3">
                  Select an auction by clicking <strong>“Farmer Link”</strong> in the
                  table below, then fill in the farmer details here.
                </div>
              )}

              {linkAuction && (
                <>
                  <div className="mb-3">
                    <span className="badge bg-primary me-2">Selected auction</span>
                    <strong>{linkAuction.title}</strong>{' '}
                    <span className="text-muted">
                      ({new Date(linkAuction.startTime).toLocaleString()})
                    </span>
                  </div>

                  <form onSubmit={handleFarmerLink} className="row g-3">
                    <div className="col-md-4">
                      <label className="form-label">Farmer name (optional)</label>
                      <input
                        type="text"
                        className="form-control"
                        value={farmerName}
                        onChange={e => setFarmerName(e.target.value)}
                        placeholder="e.g. John Kiptoo"
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label">Farmer phone (required)</label>
                      <input
                        type="tel"
                        className="form-control"
                        value={farmerPhone}
                        onChange={e => setFarmerPhone(e.target.value)}
                        placeholder="07xxxxxxxx or 2547xxxxxxxxx"
                        required
                      />
                      <div className="form-text">
                        Only this phone number will be allowed to upload goats.
                      </div>
                    </div>
                    <div className="col-md-4 d-flex align-items-end">
                      <button
                        type="submit"
                        className="btn btn-outline-success w-100"
                        disabled={farmerLinkLoading}
                      >
                        {farmerLinkLoading ? 'Generating…' : 'Generate Farmer Upload Link'}
                      </button>
                    </div>
                  </form>

                  {farmerLinkError && (
                    <div className="alert alert-danger mt-3">
                      {farmerLinkError}
                    </div>
                  )}

                  {farmerUploadLink && (
                    <div className="alert alert-success mt-3">
                      <div className="fw-bold mb-1">Upload link for the farmer:</div>
                      <div className="small mb-2">
                        <a
                          href={farmerUploadLink}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {farmerUploadLink}
                        </a>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary me-2"
                        onClick={() =>
                          navigator.clipboard?.writeText(farmerUploadLink)
                        }
                      >
                        Copy link
                      </button>
                      <span className="small text-muted ms-1">
                        Share via WhatsApp / SMS. Farmer will validate using the
                        pre-filled phone number before uploading.
                      </span>
                    </div>
                  )}
                </>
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
                    setForm({
                      title:'', description:'', location:'',
                      startTime:'', endTime:'', reservePrice:''
                    })
                    setError(null); setSuccess(null)
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </form>

        {/* Auctions table with Edit, Manage, Farmer Link & Delete */}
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
                      className="btn btn-sm btn-outline-success me-2"
                      onClick={() => openFarmerLink(a)}
                    >
                      Farmer Link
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
