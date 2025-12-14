// pages/admin/products.js
import { useState, useEffect, useMemo } from 'react'
import Head from 'next/head'
import Link from 'next/link'

// ✅ Option 1 fix: relative import (no @ alias needed)
import { uploadToSpacesDirect } from '../../lib/directUpload'

export default function AdminProducts() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [selected, setSelected] = useState([]) // bulk selection

  const [form, setForm] = useState({
    name: '',
    description: '',
    price: '',
    quantity: '',
    gender: 'Buck',
    ageRange: ''
  })

  const [imageFiles, setImageFiles] = useState([])
  const [videoFile, setVideoFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  const AGE_RANGES = useMemo(
    () => ['1-6 months', '7-12 months', '13-24 months', '25+ months'],
    []
  )

  // ---------- helpers to prevent crashes ----------
  const safeNumber = (v, fallback = 0) => {
    const n = Number(v)
    return Number.isFinite(n) ? n : fallback
  }

  const safeDate = (v) => {
    const d = new Date(v)
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString()
  }

  // load products (supports new API response: { items, total, page, limit, ... })
  const fetchProducts = async () => {
    setLoading(true)
    try {
      // Admin view: you likely want everything including non-catalog and sold
      // If you prefer catalog-only, remove all=true
      const res = await fetch('/api/products?all=true&page=1&limit=50')
      if (!res.ok) throw new Error(res.statusText)
      const data = await res.json()

      // New API returns {items: [...]}
      const items = Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data)
          ? data
          : []

      setProducts(items)
      setSelected([])
    } catch (err) {
      console.error(err)
      alert(`Error fetching products: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchProducts()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // single delete
  const handleDelete = async (id) => {
    if (!confirm('Delete this product?')) return
    try {
      await fetch(`/api/products/${id}`, { method: 'DELETE' })
    } finally {
      fetchProducts()
    }
  }

  // bulk delete
  const handleBulkDelete = async () => {
    if (!selected.length) return
    if (!confirm(`Delete ${selected.length} products?`)) return
    await Promise.all(
      selected.map((id) => fetch(`/api/products/${id}`, { method: 'DELETE' }))
    )
    fetchProducts()
  }

  // bulk archive = mark sold
  const handleBulkArchive = async () => {
    if (!selected.length) return
    if (!confirm(`Archive ${selected.length} products?`)) return
    await Promise.all(
      selected.map((id) =>
        fetch(`/api/products/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sold: true })
        })
      )
    )
    fetchProducts()
  }

  // load into form for editing
  const handleEdit = (prod) => {
    if (!prod) {
      alert('Selected product was not found. Refresh and try again.')
      return
    }

    setForm({
      name: prod.name || '',
      description: prod.description || '',
      price: prod.price != null ? String(prod.price) : '',
      quantity: prod.quantity != null ? String(prod.quantity) : '',
      gender: prod.gender || 'Buck',
      ageRange: prod.ageRange || ''
    })

    setImageFiles([])
    setVideoFile(null)
    setEditingId(prod._id)
    setShowForm(true)
    setMessage('')
  }

  // ✅ Direct upload helper (server only signs; browser uploads to Spaces)
  const uploadFile = async (file) => {
    return uploadToSpacesDirect(file)
  }

  // form handlers
  const handleChange = (e) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }))

  const handleImageSelect = (e) =>
    setImageFiles(Array.from(e.target.files || []))

  const handleVideoSelect = (e) =>
    setVideoFile(
      e.target.files && e.target.files[0] ? e.target.files[0] : null
    )

  // submit add/edit
  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setMessage('')

    try {
      // Upload media first (direct to Spaces)
      const images = await Promise.all(imageFiles.map(uploadFile))
      const video = videoFile ? await uploadFile(videoFile) : undefined

      const payload = {
        ...form,
        price: safeNumber(form.price, 0),
        quantity: safeNumber(form.quantity, 0),
        images,
        ...(video ? { video } : {})
      }

      const url = editingId ? `/api/products/${editingId}` : '/api/products'
      const method = editingId ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      if (!res.ok) throw new Error(await res.text())

      setMessage(editingId ? 'Product updated!' : 'Product added!')
      setForm({
        name: '',
        description: '',
        price: '',
        quantity: '',
        gender: 'Buck',
        ageRange: ''
      })
      setImageFiles([])
      setVideoFile(null)
      setEditingId(null)

      await fetchProducts()

      // reset native file inputs
      e.target.reset()
    } catch (err) {
      console.error(err)
      setMessage(`Error: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // selection toggles
  const toggleSelect = (id) =>
    setSelected((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : [...s, id]
    )

  const toggleSelectAll = () => {
    if (!products.length) return
    if (selected.length === products.length) setSelected([])
    else setSelected(products.map((p) => p._id).filter(Boolean))
  }

  return (
    <>
      <Head>
        <title>Admin • Products</title>
        <link
          href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css"
          rel="stylesheet"
        />
      </Head>

      <nav
        className="navbar navbar-expand-lg"
        style={{ backgroundColor: '#001f3f' }}
      >
        <div className="container-fluid">
          <Link href="/admin" legacyBehavior>
            <a className="navbar-brand text-white">EfarmerKE Admin</a>
          </Link>
        </div>
      </nav>

      <main className="container py-5">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h2 className="text-primary">Manage Products</h2>

          <button
            className="btn btn-success"
            onClick={() => {
              setShowForm((f) => !f)

              // If hiding form, reset editing state
              if (showForm) {
                setEditingId(null)
                setForm({
                  name: '',
                  description: '',
                  price: '',
                  quantity: '',
                  gender: 'Buck',
                  ageRange: ''
                })
                setImageFiles([])
                setVideoFile(null)
                setMessage('')
              }
            }}
          >
            {showForm ? 'Hide Form' : '+ Add New'}
          </button>
        </div>

        {/* Bulk Actions */}
        <div className="mb-3">
          <button
            className="btn btn-danger me-2"
            disabled={!selected.length}
            onClick={handleBulkDelete}
          >
            Delete Selected
          </button>

          <button
            className="btn btn-secondary me-2"
            disabled={!selected.length}
            onClick={handleBulkArchive}
          >
            Archive Selected
          </button>

          <button
            className="btn btn-primary"
            disabled={selected.length !== 1}
            onClick={() => {
              const prod = products.find((p) => p._id === selected[0])
              handleEdit(prod)
            }}
          >
            Edit Selected
          </button>
        </div>

        {/* Form */}
        {showForm && (
          <form
            onSubmit={handleSubmit}
            encType="multipart/form-data"
            key={editingId || 'new'}
            className="border p-4 rounded mb-5 shadow-sm"
          >
            {message && <div className="alert alert-info">{message}</div>}

            <div className="row">
              <div className="col-md-6">
                <label className="form-label">Name</label>
                <input
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  required
                  className="form-control mb-3"
                />

                <label className="form-label">Description</label>
                <textarea
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  rows={3}
                  className="form-control mb-3"
                />

                <label className="form-label">Price (KSH)</label>
                <input
                  type="number"
                  name="price"
                  value={form.price}
                  onChange={handleChange}
                  required
                  className="form-control mb-3"
                />

                <label className="form-label">Quantity</label>
                <input
                  type="number"
                  name="quantity"
                  value={form.quantity}
                  onChange={handleChange}
                  min="0"
                  required
                  className="form-control mb-3"
                />
              </div>

              <div className="col-md-6">
                <label className="form-label">Gender</label>
                <select
                  name="gender"
                  value={form.gender}
                  onChange={handleChange}
                  required
                  className="form-select mb-3"
                >
                  <option value="Buck">Buck</option>
                  <option value="Doe">Doe</option>
                </select>

                <label className="form-label">Age Range</label>
                <select
                  name="ageRange"
                  value={form.ageRange}
                  onChange={handleChange}
                  required
                  className="form-select mb-3"
                >
                  <option value="">-- Select --</option>
                  {AGE_RANGES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>

                <label className="form-label">Images</label>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImageSelect}
                  className="form-control mb-3"
                />

                <label className="form-label">Video (optional)</label>
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleVideoSelect}
                  className="form-control mb-3"
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving
                ? editingId
                  ? 'Updating…'
                  : 'Saving…'
                : editingId
                  ? 'Update'
                  : 'Save'}
            </button>
          </form>
        )}

        {/* Table */}
        {loading ? (
          <p>Loading…</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-striped align-middle">
              <thead className="table-dark">
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      checked={
                        products.length > 0 &&
                        selected.length === products.length
                      }
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th>Image</th>
                  <th>Name</th>
                  <th>Price</th>
                  <th>Qty</th>
                  <th>Gender</th>
                  <th>Age</th>
                  <th>Created</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {products.map((p) => {
                  const priceNum = safeNumber(p.price, 0)
                  const qtyNum = safeNumber(p.quantity, 0)

                  return (
                    <tr key={p._id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selected.includes(p._id)}
                          onChange={() => toggleSelect(p._id)}
                        />
                      </td>

                      <td>
                        {p.images?.[0] && (
                          <img
                            src={p.images[0]}
                            width={60}
                            height={60}
                            alt={p.name || 'Product image'}
                            style={{ objectFit: 'cover', borderRadius: 4 }}
                          />
                        )}
                      </td>

                      <td>{p.name}</td>
                      <td>KSH {priceNum.toLocaleString()}</td>
                      <td>{qtyNum}</td>
                      <td>{p.gender}</td>
                      <td>{p.ageRange}</td>
                      <td>{safeDate(p.createdAt)}</td>

                      <td>
                        <button
                          className="btn btn-sm btn-outline-primary me-1"
                          onClick={() => handleEdit(p)}
                        >
                          Edit
                        </button>
                        <button
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDelete(p._id)}
                        >
                          Del
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <footer
        className="text-center py-3"
        style={{ backgroundColor: '#001f3f' }}
      >
        <p className="mb-0 text-white">© 2025 EfarmerKE</p>
      </footer>
    </>
  )
}
