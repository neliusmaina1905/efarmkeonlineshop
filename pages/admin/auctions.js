//pages/admin/auctions.js
import { useState, useEffect } from 'react'
import Head from 'next/head'
import Link from 'next/link'

export default function AdminAuctions() {
  const [auctions, setAuctions] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({
    title:'', description:'', location:'',
    startTime:'', endTime:'', reservePrice:'', items:''
  })
  const [editingId, setEditingId] = useState(null)

  useEffect(() => {
    fetch('/api/auctions')
      .then(r => r.json())
      .then(setAuctions)
      .finally(() => setLoading(false))
  }, [])

  const refresh = () =>
    fetch('/api/auctions').then(r => r.json()).then(setAuctions)

  const handleSubmit = async e => {
    e.preventDefault()
    const body = {
      ...form,
      reservePrice: Number(form.reservePrice),
      items: form.items.split(',').map(i => i.trim()),
    }
    const url = editingId
      ? `/api/auctions/${editingId}`
      : '/api/auctions'
    const method = editingId ? 'PUT' : 'POST'
    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(body),
    })
    setForm({
      title:'', description:'', location:'',
      startTime:'', endTime:'', reservePrice:'', items:''
    })
    setEditingId(null)
    refresh()
  }

  const handleEdit = a => {
    setEditingId(a._id)
    setForm({
      title:        a.title,
      description:  a.description || '',
      location:     a.location || '',
      startTime:    a.startTime.slice(0,16),
      endTime:      a.endTime.slice(0,16),
      reservePrice: a.reservePrice,
      items:        a.items.join(','),
    })
  }

  const handleDelete = async id => {
    if (!confirm('Delete?')) return
    await fetch(`/api/auctions/${id}`, { method:'DELETE' })
    refresh()
  }

  if (loading) return <p>Loading…</p>

  return (
    <>
      <Head><title>Admin • Auctions</title></Head>
      <main className="container py-5">
        <h2>Auctions</h2>
        <form onSubmit={handleSubmit} className="mb-5">
          <div className="row g-3">
            <div className="col-md-6">
              <input
                className="form-control"
                placeholder="Title"
                value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-6">
              <input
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
            <div className="col-md-8">
              <input
                className="form-control"
                placeholder="Item IDs (comma‑separated)"
                value={form.items}
                onChange={e => setForm(f => ({ ...f, items: e.target.value }))}
              />
            </div>
            <div className="col-12">
              <button className="btn btn-primary me-2">
                {editingId ? 'Update Auction' : 'Create Auction'}
              </button>
              {editingId && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => {
                    setEditingId(null)
                    setForm({
                      title:'', description:'', location:'',
                      startTime:'', endTime:'', reservePrice:'', items:''
                    })
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </form>

        <table className="table">
          <thead><tr><th>Title</th><th>Starts</th><th></th></tr></thead>
          <tbody>
            {auctions.map(a => (
              <tr key={a._id}>
                <td>{a.title}</td>
                <td>{new Date(a.startTime).toLocaleString()}</td>
                <td>
                  <button className="btn btn-sm btn-outline-primary me-2" onClick={() => handleEdit(a)}>
                    Edit
                  </button>
                  <button className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(a._id)}>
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
