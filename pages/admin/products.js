// pages/admin/products.js
import { useState, useEffect } from 'react'
import Head from 'next/head'
import Link from 'next/link'

export default function AdminProducts() {
  const [products, setProducts]       = useState([])
  const [loading, setLoading]         = useState(true)
  const [showForm, setShowForm]       = useState(false)
  const [editingId, setEditingId]     = useState(null)

  // Form now includes ageRange
  const [form, setForm] = useState({
    name: '',
    description: '',
    price: '',
    quantity: '',
    gender: 'Buck',
    ageRange: ''
  })
  const [imageFiles, setImageFiles] = useState([])
  const [videoFile, setVideoFile]   = useState(null)
  const [saving, setSaving]         = useState(false)
  const [message, setMessage]       = useState('')

  const AGE_RANGES = [
    '1-6 months',
    '7-12 months',
    '13-24 months',
    '25+ months'
  ]

  // Fetch all products
  const fetchProducts = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/products')
      if (!res.ok) throw new Error(res.statusText)
      setProducts(await res.json())
    } catch (err) {
      console.error(err)
      alert(`Error fetching products: ${err.message}`)
    }
    setLoading(false)
  }
  useEffect(fetchProducts, [])

  // Delete product
  const handleDelete = async id => {
    if (!confirm('Delete this product?')) return
    try {
      const res = await fetch(`/api/products/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(await res.text())
      setProducts(ps => ps.filter(p => p._id !== id))
    } catch (err) {
      alert(`Delete failed: ${err.message}`)
    }
  }

  // Load product into form for editing
  const handleEdit = prod => {
    setForm({
      name:        prod.name || '',
      description: prod.description || '',
      price:       prod.price.toString(),
      quantity:    (prod.quantity || 0).toString(),
      gender:      prod.gender || 'Buck',
      ageRange:    prod.ageRange || ''
    })
    setImageFiles([])   // clear any new selections
    setVideoFile(null)
    setEditingId(prod._id)
    setShowForm(true)
    setMessage('')
  }

  // Upload helper
  const uploadFile = async file => {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/upload', { method: 'POST', body: fd })
    if (!res.ok) throw new Error('Upload failed')
    return (await res.json()).url
  }

  // Form handlers
  const handleChange = e =>
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))

  const handleImageSelect = e =>
    setImageFiles(Array.from(e.target.files))

  const handleVideoSelect = e =>
    setVideoFile(e.target.files[0] || null)

  // Add or update product
  const handleSubmit = async e => {
    e.preventDefault()
    setSaving(true)
    setMessage('')

    try {
      // upload any new media
      const images = await Promise.all(imageFiles.map(uploadFile))
      const video  = videoFile ? await uploadFile(videoFile) : undefined

      // payload includes ageRange
      const payload = {
        name:        form.name,
        description: form.description,
        price:       Number(form.price),
        quantity:    Number(form.quantity),
        gender:      form.gender,
        ageRange:    form.ageRange,
        images,
        ...(video && { video })
      }

      const url    = editingId ? `/api/products/${editingId}` : '/api/products'
      const method = editingId ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(payload)
      })
      if (!res.ok) throw new Error(await res.text())

      setMessage(editingId ? 'Product updated!' : 'Product added!')
      // reset form state & file inputs
      setForm({
        name: '', description: '', price: '',
        quantity: '', gender: 'Buck', ageRange: ''
      })
      setImageFiles([])
      setVideoFile(null)
      setEditingId(null)
      fetchProducts()
      e.target.reset()  // this clears the <input type="file"> fields
    } catch (err) {
      console.error(err)
      setMessage(`Error: ${err.message}`)
    }
    setSaving(false)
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

      <nav className="navbar navbar-expand-lg" style={{ backgroundColor: '#001f3f' }}>
        <div className="container-fluid">
          <Link href="/admin" className="navbar-brand text-white">
            EfarmerKE Admin
          </Link>
        </div>
      </nav>

      <main className="container py-5">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h2 className="text-primary">Manage Products</h2>
          <button
            className="btn btn-success"
            onClick={() => {
              setShowForm(f => !f)
              if (showForm) {
                setEditingId(null)
                setForm({
                  name: '', description: '', price: '',
                  quantity: '', gender: 'Buck', ageRange: ''
                })
                setMessage('')
              }
            }}
          >
            {showForm ? 'Hide Form' : '+ Add New Product'}
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmit}
            encType="multipart/form-data"
            key={editingId || 'new'}
            className="border p-4 rounded mb-5 shadow-sm"
          >
            {message && <div className="alert alert-info">{message}</div>}

            {/* Name */}
            <div className="mb-3">
              <label className="form-label">Name</label>
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                required
                className="form-control"
              />
            </div>

            {/* Description */}
            <div className="mb-3">
              <label className="form-label">Description</label>
              <textarea
                name="description"
                value={form.description}
                onChange={handleChange}
                rows={3}
                className="form-control"
              />
            </div>

            {/* Price */}
            <div className="mb-3">
              <label className="form-label">Price (KSH)</label>
              <input
                type="number"
                name="price"
                value={form.price}
                onChange={handleChange}
                required
                className="form-control"
              />
            </div>

            {/* Quantity */}
            <div className="mb-3">
              <label className="form-label">Quantity Available</label>
              <input
                type="number"
                name="quantity"
                value={form.quantity}
                onChange={handleChange}
                min="0"
                required
                className="form-control"
              />
            </div>

            {/* Gender */}
            <div className="mb-3">
              <label className="form-label">Gender</label>
              <select
                name="gender"
                value={form.gender}
                onChange={handleChange}
                required
                className="form-select"
              >
                <option value="Buck">Buck</option>
                <option value="Doe">Doe</option>
              </select>
            </div>

            {/* Age Range */}
            <div className="mb-3">
              <label className="form-label">Age Range</label>
              <select
                name="ageRange"
                value={form.ageRange}
                onChange={handleChange}
                required
                className="form-select"
              >
                <option value="">-- Select Age Range --</option>
                {AGE_RANGES.map(r => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            {/* Images */}
            <div className="mb-3">
              <label className="form-label">Images</label>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageSelect}
                className="form-control"
              />
            </div>

            {/* Video */}
            <div className="mb-3">
              <label className="form-label">Video (optional)</label>
              <input
                type="file"
                accept="video/*"
                onChange={handleVideoSelect}
                className="form-control"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving
                ? editingId ? 'Updating…' : 'Saving…'
                : editingId ? 'Update Product' : 'Save Product'}
            </button>
          </form>
        )}

        {loading ? (
          <p>Loading products…</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-striped align-middle">
              <thead className="table-dark">
                <tr>
                  <th>Image</th>
                  <th>Name</th>
                  <th>Price</th>
                  <th>Qty</th>
                  <th>Gender</th>
                  <th>Age</th>
                  <th>Created At</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {products.map(p => (
                  <tr key={p._id}>
                    <td>
                      {p.images?.[0] && (
                        <img
                          src={p.images[0]}
                          alt=""
                          width={60}
                          height={60}
                          style={{ objectFit: 'cover', borderRadius: 4 }}
                        />
                      )}
                    </td>
                    <td>{p.name}</td>
                    <td>KSH {p.price.toLocaleString()}</td>
                    <td>{p.quantity}</td>
                    <td>{p.gender}</td>
                    <td>{p.ageRange}</td>
                    <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button
                        className="btn btn-sm btn-outline-primary me-2"
                        onClick={() => handleEdit(p)}
                      >
                        Edit
                      </button>
                      <button
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => handleDelete(p._id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <footer className="text-center py-3" style={{ backgroundColor: '#001f3f' }}>
        <p className="mb-0 text-white">© 2025 EfarmerKE</p>
      </footer>
    </>
  )
}
