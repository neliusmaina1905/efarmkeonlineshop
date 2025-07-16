// pages/admin/auctions.js
import { useState, useEffect } from 'react'
import Head from 'next/head'
import Link from 'next/link'

export default function AdminAuctions() {
  const [auctions, setAuctions] = useState([])
  const [loading, setLoading] = useState(true)

  // Auction form state
  const [form, setForm] = useState({
    title: '',
    description: '',
    location: '',
    startTime: '',
    endTime: '',
    reservePrice: ''
  })
  const [items, setItems] = useState([])         // array of product IDs in this auction
  const [editingId, setEditingId] = useState(null)

  // New product sub-form state
  const [newProd, setNewProd] = useState({
    name: '',
    description: '',
    price: '',
    quantity: '',
    gender: 'Buck'
  })
  const [imageFiles, setImageFiles] = useState([])
  const [videoFile, setVideoFile] = useState(null)
  const [prodSaving, setProdSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    fetch('/api/auctions')
      .then(res => res.json())
      .then(data => setAuctions(data))
      .finally(() => setLoading(false))
  }, [])

  const refresh = () =>
    fetch('/api/auctions')
      .then(res => res.json())
      .then(setAuctions)

  // Utility to upload a file and return URL
  const uploadFile = async file => {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/upload', { method: 'POST', body: fd })
    if (!res.ok) throw new Error('Upload failed')
    const { url } = await res.json()
    return url
  }

  // Handle adding a single product (with images/video) to auction
  const handleAddProduct = async e => {
    e.preventDefault()
    setProdSaving(true)
    setMessage('')
    try {
      // upload images
      const imgs = await Promise.all(imageFiles.map(uploadFile))
      // optionally upload video
      const videoUrl = videoFile ? await uploadFile(videoFile) : undefined

      // create product via API
      const payload = {
        ...newProd,
        price: Number(newProd.price),
        quantity: Number(newProd.quantity),
        gender: newProd.gender,
        images: imgs,
        ...(videoUrl && { video: videoUrl })
      }
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      if (!res.ok) throw new Error(await res.text())
      const created = await res.json()
      setItems(prev => [...prev, created._id])
      setMessage('Item added to auction')
      // reset new product form
      setNewProd({ name: '', description: '', price: '', quantity: '', gender: 'Buck' })
      setImageFiles([])
      setVideoFile(null)
    } catch (err) {
      setMessage(`Error: ${err.message}`)
    }
    setProdSaving(false)
  }

  // Handle creating/updating auction
  const handleSubmit = async e => {
    e.preventDefault()
    const body = {
      ...form,
      reservePrice: Number(form.reservePrice),
      items
    }
    const url = editingId ? `/api/auctions/${editingId}` : '/api/auctions'
    const method = editingId ? 'PUT' : 'POST'
    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    // reset form
    setForm({ title: '', description: '', location: '', startTime: '', endTime: '', reservePrice: '' })
    setItems([])
    setEditingId(null)
    refresh()
  }

  const handleEdit = a => {
    setEditingId(a._id)
    setForm({
      title: a.title,
      description: a.description || '',
      location: a.location || '',
      startTime: a.startTime.slice(0,16),
      endTime: a.endTime.slice(0,16),
      reservePrice: a.reservePrice.toString()
    })
    setItems(a.items)
  }

  const handleDelete = async id => {
    if (!confirm('Delete auction?')) return
    await fetch(`/api/auctions/${id}`, { method: 'DELETE' })
    refresh()
  }

  if (loading) return <p>Loading…</p>

  return (
    <>
      <Head><title>Admin • Auctions</title></Head>
      <main className="container py-5">
        <h2 className="mb-4">Auctions</h2>

        {/* Auction Details Form */}
        <form onSubmit={handleSubmit} className="mb-5">
          <div className="row g-3">
            <div className="col-md-6">
              <input
                type="text"
                className="form-control"
                placeholder="Auction Title"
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
              <button type="submit" className="btn btn-primary me-2">
                {editingId ? 'Update Auction' : 'Create Auction'}
              </button>
              {editingId && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => {
                    setEditingId(null)
                    setForm({ title: '', description: '', location: '', startTime: '', endTime: '', reservePrice: '' })
                    setItems([])
                  }}
                >Cancel</button>
              )}
            </div>
          </div>
        </form>

        {/* Sub-Form: Add New Product to Auction */}
        <h4 className="mb-3">Add Item to Auction</h4>
        {message && <div className="alert alert-info">{message}</div>}
        <form onSubmit={handleAddProduct} className="mb-4">
          <div className="row g-3">
            <div className="col-md-3">
              <input
                className="form-control"
                placeholder="Product Name"
                value={newProd.name}
                onChange={e => setNewProd(p => ({ ...p, name: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-3">
              <input
                className="form-control"
                placeholder="Description"
                value={newProd.description}
                onChange={e => setNewProd(p => ({ ...p, description: e.target.value }))}
              />
            </div>
            <div className="col-md-2">
              <input
                type="number"
                className="form-control"
                placeholder="Price"
                value={newProd.price}
                onChange={e => setNewProd(p => ({ ...p, price: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-2">
              <input
                type="number"
                className="form-control"
                placeholder="Qty"
                value={newProd.quantity}
                onChange={e => setNewProd(p => ({ ...p, quantity: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-2">
              <select
                className="form-select"
                value={newProd.gender}
                onChange={e => setNewProd(p => ({ ...p, gender: e.target.value }))}
                required
              >
                <option value="Buck">Buck</option>
                <option value="Doe">Doe</option>
              </select>
            </div>
            <div className="col-md-3">
              <input
                type="file"
                accept="image/*"
                multiple
                className="form-control"
                onChange={e => setImageFiles([...e.target.files])}
                required
              />
            </div>
            <div className="col-md-3">
              <input
                type="file"
                accept="video/*"
                className="form-control"
                onChange={e => setVideoFile(e.target.files[0] || null)}
              />
            </div>
            <div className="col-md-1 d-grid">
              <button type="submit" className="btn btn-success" disabled={prodSaving}>
                +
              </button>
            </div>
          </div>
        </form>

        {/* List of Items in this Auction */}
        <h5>Current Items</h5>
        <ul className="list-group mb-5">
          {items.length ? items.map(id => (
            <li key={id} className="list-group-item d-flex justify-content-between">
              {id}
              <button className="btn btn-sm btn-outline-danger" onClick={() => setItems(prev => prev.filter(x => x !== id))}>
                Remove
              </button>
            </li>
          )) : (
            <li className="list-group-item">No items added</li>
          )}
        </ul>

        {/* Existing Auctions Table */}
        <table className="table">
          <thead><tr><th>Title</th><th>Starts</th><th>Actions</th></tr></thead>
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
