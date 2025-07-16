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

  // New product sub-form state
  const [newProd, setNewProd] = useState({
    name: '', description: '', price: '', quantity: '', gender: 'Buck'
  })
  const [imageFiles, setImageFiles] = useState([])
  const [videoFile, setVideoFile] = useState(null)
  const [prodSaving, setProdSaving] = useState(false)
  const [message, setMessage] = useState('')

  // feedback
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

  const fetchAuctionById = async id => {
    try {
      const res = await fetch(`/api/auctions/${id}`)
      if (!res.ok) throw new Error('Fetch auction failed')
      const a = await res.json()
      setForm({
        title: a.title,
        description: a.description || '',
        location: a.location || '',
        startTime: a.startTime.slice(0,16),
        endTime: a.endTime.slice(0,16),
        reservePrice: a.reservePrice.toString(),
      })
      setItems(a.items)
    } catch (err) {
      console.error(err)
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
    const isEdit = Boolean(editingId)
    const url = isEdit ? `/api/auctions/${editingId}` : '/api/auctions'
    const method = isEdit ? 'PUT' : 'POST'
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
      const data = isEdit ? null : await res.json()  // on POST returns { _id }

      // if created, enter edit mode immediately
      const id = isEdit ? editingId : data._id
      setEditingId(id)

      // fetch back full details (including items=[])
      await fetchAuctionById(id)
      setSuccess(isEdit ? 'Auction updated!' : 'Auction created!')
      // keep form populated for further edits
      await fetchAuctions()
    } catch (err) {
      console.error(err)
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleAddProduct = async e => {
    e.preventDefault()
    setProdSaving(true)
    setMessage('')
    try {
      // upload files
      const imgs = await Promise.all(imageFiles.map(async file => {
        const fd = new FormData(); fd.append('file', file)
        const res = await fetch('/api/upload', { method:'POST', body:fd })
        if (!res.ok) throw new Error('Upload failed')
        return (await res.json()).url
      }))
      const videoUrl = videoFile
        ? (await fetch('/api/upload', { method:'POST', body: (() => { const f=new FormData(); f.append('file',videoFile); return f })() })).json().then(j=>j.url)
        : undefined

      const prodPayload = {
        ...newProd,
        price: Number(newProd.price),
        quantity: Number(newProd.quantity),
        gender: newProd.gender,
        images: imgs,
        ...(videoUrl && { video: videoUrl })
      }
      const res = await fetch('/api/products', {
        method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(prodPayload)
      })
      if (!res.ok) throw new Error(await res.text())
      const { _id } = await res.json()
      setItems(prev => [...prev, _id])
      setMessage('Item added to auction')
      // reset newProd
      setNewProd({ name:'', description:'', price:'', quantity:'', gender:'Buck' })
      setImageFiles([])
      setVideoFile(null)
    } catch (err) {
      console.error(err)
      setMessage(`Error: ${err.message}`)
    } finally {
      setProdSaving(false)
    }
  }

  if (loading) return <p>Loading…</p>

  return (
    <>
      <Head><title>Admin • Auctions</title></Head>
      <main className="container py-5">
        <h2 className="mb-4">Auctions</h2>

        {/* Success / Error Feedback */}
        {error && <div className="alert alert-danger">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        {/* Auction Form */}
        <form onSubmit={handleSubmit} className="mb-5">
          <div className="row g-3">
            <div className="col-md-6">
              <input type="text" className="form-control" placeholder="Title"
                value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))}
                required
              />
            </div>
            <div className="col-md-6">
              <input type="text" className="form-control" placeholder="Location"
                value={form.location} onChange={e=>setForm(f=>({...f,location:e.target.value}))}
              />
            </div>
            <div className="col-md-6">
              <input type="datetime-local" className="form-control"
                value={form.startTime} onChange={e=>setForm(f=>({...f,startTime:e.target.value}))}
                required
              />
            </div>
            <div className="col-md-6">
              <input type="datetime-local" className="form-control"
                value={form.endTime} onChange={e=>setForm(f=>({...f,endTime:e.target.value}))}
                required
              />
            </div>
            <div className="col-md-4">
              <input type="number" className="form-control" placeholder="Reserve Price"
                value={form.reservePrice} onChange={e=>setForm(f=>({...f,reservePrice:e.target.value}))}
              />
            </div>
            <div className="col-12">
              <button type="submit" className="btn btn-primary me-2" disabled={saving}>
                {saving
                  ? editingId ? 'Updating…' : 'Creating…'
                  : editingId ? 'Update Auction' : 'Create Auction'
                }
              </button>
              {editingId && !saving && (
                <button type="button" className="btn btn-outline-secondary"
                  onClick={()=>{setEditingId(null); setForm({title:'',description:'',location:'',startTime:'',endTime:'',reservePrice:''}); setItems([]); setError(null); setSuccess(null)}}
                >Cancel</button>
              )}
            </div>
          </div>
        </form>

        {/* Show item sub-form only when we have an auction id */}
        {editingId && (
          <>
            <h4>Add Item to Auction</h4>
            {message && <div className="alert alert-info">{message}</div>}
            <form onSubmit={handleAddProduct} className="mb-4">
              {/* Fields for newProd (name, desc, price, qty, gender, images, video) */}
              {/* ... identical to above code ... */}
            </form>

            <h5>Items in this Auction ({items.length})</h5>
            <ul className="list-group mb-5">
              {items.length ? items.map(id=>(
                <li key={id} className="list-group-item d-flex justify-content-between">
                  {id}
                  <button className="btn btn-sm btn-outline-danger" onClick={()=>setItems(prev=>prev.filter(x=>x!==id))}>
                    Remove
                  </button>
                </li>
              )) : (
                <li className="list-group-item">No items added</li>
              )}
            </ul>
          </>
        )}

        {/* Existing Auctions */}
        <table className="table">
          <thead><tr><th>Title</th><th>Starts</th><th>Actions</th></tr></thead>
          <tbody>
            {auctions.map(a=>(
              <tr key={a._id}>
                <td>{a.title}</td>
                <td>{new Date(a.startTime).toLocaleString()}</td>
                <td>
                  <button className="btn btn-sm btn-outline-primary me-2" onClick={()=>{setEditingId(a._id); fetchAuctionById(a._id); setError(null); setSuccess(null)}}>
                    Edit
                  </button>
                  <button className="btn btn-sm btn-outline-danger" onClick={async()=>{if(confirm('Delete?')){await fetch(`/api/auctions/${a._id}`,{method:'DELETE'});fetchAuctions()}}}>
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
