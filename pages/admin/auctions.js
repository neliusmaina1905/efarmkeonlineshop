// pages/admin/auctions.js
import { useState, useEffect } from 'react'
import Head from 'next/head'
import Link from 'next/link'

export default function AdminAuctions() {
  const [auctions, setAuctions] = useState([])
  const [loading, setLoading] = useState(true)

  // Auction form state
  const [form, setForm] = useState({
    title: '', description: '', location: '',
    startTime: '', endTime: '', reservePrice: ''
  })
  const [items, setItems] = useState([])
  const [editingId, setEditingId] = useState(null)

  // status flags
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  useEffect(() => {
    fetchAuctions()
  }, [])

  const fetchAuctions = async () => {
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

  const handleSubmit = async e => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setSuccess(null)

    const payload = {
      ...form,
      reservePrice: Number(form.reservePrice),
      items
    }
    const url = editingId
      ? `/api/auctions/${editingId}`
      : '/api/auctions'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      if (!res.ok) {
        const text = await res.text()
        throw new Error(text || res.statusText)
      }

      setSuccess(editingId ? 'Auction updated!' : 'Auction created!')
      setForm({ title:'', description:'', location:'', startTime:'', endTime:'', reservePrice:'' })
      setItems([])
      setEditingId(null)
      await fetchAuctions()
    } catch (err) {
      console.error(err)
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p>Loading…</p>

  return (
    <>
      <Head><title>Admin • Auctions</title></Head>
      <main className="container py-5">
        <h2>Auctions</h2>

        {/* Feedback */}
        {error && <div className="alert alert-danger">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        {/* Create / Edit Auction Form */}
        <form onSubmit={handleSubmit} className="mb-5">
          <div className="row g-3">
            <div className="col-md-6">
              <input
                className="form-control"
                placeholder="Title"
                value={form.title}
                onChange={e=>setForm(f=>({...f,title:e.target.value}))}
                required
              />
            </div>
            <div className="col-md-6">
              <input
                className="form-control"
                placeholder="Location"
                value={form.location}
                onChange={e=>setForm(f=>({...f,location:e.target.value}))}
              />
            </div>
            <div className="col-md-6">
              <input
                type="datetime-local"
                className="form-control"
                value={form.startTime}
                onChange={e=>setForm(f=>({...f,startTime:e.target.value}))}
                required
              />
            </div>
            <div className="col-md-6">
              <input
                type="datetime-local"
                className="form-control"
                value={form.endTime}
                onChange={e=>setForm(f=>({...f,endTime:e.target.value}))}
                required
              />
            </div>
            <div className="col-md-4">
              <input
                type="number"
                className="form-control"
                placeholder="Reserve Price"
                value={form.reservePrice}
                onChange={e=>setForm(f=>({...f,reservePrice:e.target.value}))}
              />
            </div>
            <div className="col-12">
              <button
                type="submit"
                className="btn btn-primary me-2"
                disabled={saving}
              >
                {saving
                  ? editingId
                    ? 'Updating…'
                    : 'Creating…'
                  : editingId
                  ? 'Update Auction'
                  : 'Create Auction'}
              </button>
              {editingId && !saving && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => {
                    setEditingId(null)
                    setForm({ title:'', description:'', location:'', startTime:'', endTime:'', reservePrice:'' })
                    setItems([])
                    setError(null)
                    setSuccess(null)
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </form>

        {/* Items List */}
        <h5>Items in this Auction ({items.length})</h5>
        <ul className="list-group mb-5">
          {items.length > 0
            ? items.map(id => (
                <li
                  key={id}
                  className="list-group-item d-flex justify-content-between align-items-center"
                >
                  {id}
                  <button
                    className="btn btn-sm btn-outline-danger"
                    onClick={() =>
                      setItems(prev => prev.filter(x => x !== id))
                    }
                  >
                    Remove
                  </button>
                </li>
              ))
            : <li className="list-group-item">No items added</li>
          }
        </ul>

        {/* Existing Auctions Table */}
        <table className="table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Starts</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {auctions.map(a => (
              <tr key={a._id}>
                <td>{a.title}</td>
                <td>{new Date(a.startTime).toLocaleString()}</td>
                <td>
                  <button
                    className="btn btn-sm btn-outline-primary me-2"
                    onClick={() => {
                      setEditingId(a._id)
                      setForm({
                        title: a.title,
                        description: a.description || '',
                        location: a.location || '',
                        startTime: a.startTime.slice(0,16),
                        endTime: a.endTime.slice(0,16),
                        reservePrice: a.reservePrice.toString(),
                      })
                      setItems(a.items)
                      setError(null)
                      setSuccess(null)
                    }}
                  >
                    Edit
                  </button>
                  <button
                    className="btn btn-sm btn-outline-danger"
                    onClick={async () => {
                      if (!confirm('Delete auction?')) return
                      await fetch(`/api/auctions/${a._id}`, { method:'DELETE' })
                      await fetchAuctions()
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </main>
    </>
  )
}
