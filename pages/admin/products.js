// pages/admin/products.js
import { useState, useEffect } from 'react'
import Head from 'next/head'
import Link from 'next/link'

export default function AdminProducts() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)

  // Form state
  const [form, setForm] = useState({ name: '', description: '', price: '' })
  const [imageFiles, setImageFiles] = useState([])
  const [videoFile, setVideoFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  // Fetch products from API
  const fetchProducts = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/products')
      if (!res.ok) throw new Error(`Fetch failed: ${res.status}`)
      const data = await res.json()
      setProducts(data)
    } catch (err) {
      console.error('Error fetching products:', err)
      alert(`Error fetching products: ${err.message}`)
    }
    setLoading(false)
  }

  // Delete product
  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this product?')) return

    try {
      const res = await fetch(`/api/products/${id}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const text = await res.text()
        throw new Error(text || res.statusText)
      }
      // remove from state immediately
      setProducts(prev => prev.filter(p => p._id !== id))
    } catch (err) {
      console.error('Delete failed:', err)
      alert(`Delete failed: ${err.message}`)
    }
  }

  useEffect(fetchProducts, [])

  const handleChange = e =>
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }))
  const handleImageSelect = e => setImageFiles(Array.from(e.target.files))
  const handleVideoSelect = e => setVideoFile(e.target.files[0] || null)

  const uploadFile = async file => {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/upload', { method: 'POST', body: fd })
    if (!res.ok) throw new Error('Upload failed')
    const { url } = await res.json()
    return url
  }

  const handleSubmit = async e => {
    e.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      const uploadedImages = await Promise.all(imageFiles.map(uploadFile))
      const uploadedVideo = videoFile ? await uploadFile(videoFile) : ''
      const payload = {
        ...form,
        price: Number(form.price),
        images: uploadedImages,
        video: uploadedVideo || undefined,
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
            onClick={() => setShowForm(!showForm)}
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
            {message && <div className="alert alert-success">{message}</div>}
            {/* ... form fields unchanged ... */}
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save'}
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
                {products.map(prod => (
                  <tr key={prod._id}>
                    <td>
                      {prod.images?.[0] && (
                        <img
                          src={prod.images[0]}
                          alt={prod.name}
                          width={60}
                          height={60}
                          style={{
                            objectFit: 'cover',
                            borderRadius: '0.25rem',
                          }}
                        />
                      )}
                    </td>
                    <td>{prod.name}</td>
                    <td>KSH {prod.price.toLocaleString()}</td>
                    <td>
                      {new Date(prod.createdAt).toLocaleDateString()}
                    </td>
                    <td>
                      <button
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => handleDelete(prod._id)}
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
