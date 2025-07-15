// pages/admin/products.js
import { useState, useEffect } from 'react'
import Head from 'next/head'
import Link from 'next/link'

export default function AdminProducts() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)

  // Form state
  const [form, setForm] = useState({
    name: '',
    description: '',
    price: '',
  })
  const [imageFiles, setImageFiles] = useState([])
  const [videoFile, setVideoFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  // Fetch products
  const fetchProducts = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/products')
      if (!res.ok) throw new Error(`Fetch failed: ${res.status}`)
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
    if (!confirm('Are you sure?')) return
    try {
      const res = await fetch(`/api/products/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(await res.text() || res.statusText)
      setProducts(p => p.filter(x => x._id !== id))
    } catch (err) {
      console.error(err)
      alert(`Delete failed: ${err.message}`)
    }
  }

  // Utility to upload a single file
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
  const handleImageSelect = e => setImageFiles(Array.from(e.target.files))
  const handleVideoSelect = e => setVideoFile(e.target.files[0] || null)

  // Submit new product
  const handleSubmit = async e => {
    e.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      const images = await Promise.all(imageFiles.map(uploadFile))
      const video = videoFile ? await uploadFile(videoFile) : undefined

      const payload = {
        ...form,
        price: Number(form.price),
        images,
        ...(video && { video }),
      }
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(await res.text())
      setMessage('Product saved successfully!')
      setForm({ name: '', description: '', price: '' })
      setImageFiles([])
      setVideoFile(null)
      fetchProducts()
      e.target.reset()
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
            onClick={() => setShowForm(v => !v)}
          >
            {showForm ? 'Hide Form' : '+ Add New Product'}
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmit}
            encType="multipart/form-data"
            className="border p-4 rounded mb-5 shadow-sm"
          >
            {message && <div className="alert alert-info">{message}</div>}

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

            <div className="mb-3">
              <label className="form-label">Images</label>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageSelect}
                required
                className="form-control"
              />
            </div>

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
              {saving ? 'Saving…' : 'Save'}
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
                          style={{ objectFit: 'cover', borderRadius: '4px' }}
                        />
                      )}
                    </td>
                    <td>{p.name}</td>
                    <td>KSH {p.price.toLocaleString()}</td>
                    <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                    <td>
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

      <footer
        className="text-center py-3"
        style={{ backgroundColor: '#001f3f' }}
      >
        <p className="mb-0 text-white">© 2025 EfarmerKE</p>
      </footer>
    </>
  )
}
