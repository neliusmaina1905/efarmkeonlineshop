// pages/admin/auctions/[id].js
import { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import Link from 'next/link'

export default function AuctionManager() {
  const router = useRouter()
  const { id } = router.query

  const [loading, setLoading] = useState(true)
  const [auction, setAuction] = useState(null)
  const [form, setForm] = useState({
    title:'', description:'', location:'',
    startTime:'', endTime:'', reservePrice:''
  })
  const [items, setItems] = useState([])

  // new goat inputs
  const [newGoat, setNewGoat] = useState({ name:'', description:'', price:'', quantity:'', gender:'Buck' })
  const [images, setImages] = useState([])
  const [video, setVideo] = useState(null)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!id) return
    fetchAuction()
  }, [id])

  async function fetchAuction() {
    setLoading(true)
    try {
      const res = await fetch(`/api/auctions/${id}`)
      if (!res.ok) throw new Error('Failed to load')
      const a = await res.json()
      setAuction(a)
      setForm({
        title: a.title,
        description: a.description || '',
        location: a.location || '',
        startTime: a.startTime.slice(0,16),
        endTime: a.endTime.slice(0,16),
        reservePrice: a.reservePrice.toString()
      })
      setItems(a.items)
    } catch (err) {
      console.error(err)
      setMessage(`Error: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  async function saveDetails(e) {
    e.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      const payload = {
        ...form,
        reservePrice: Number(form.reservePrice),
        items
      }
      const res = await fetch(`/api/auctions/${id}`, {
        method:'PUT',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify(payload)
      })
      if (!res.ok) throw new Error(await res.text())
      setMessage('Auction details saved')
      await fetchAuction()
    } catch (err) {
      console.error(err)
      setMessage(`Error: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  async function addGoat(e) {
    e.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      // upload images via /api/upload
      const urls = []
      for (let file of images) {
        const fd = new FormData(); fd.append('file', file)
        const r = await fetch('/api/upload',{method:'POST',body:fd})
        if (!r.ok) throw new Error('Image upload failed')
        urls.push((await r.json()).url)
      }
      let videoUrl = ''
      if (video) {
        const fd2 = new FormData(); fd2.append('file', video)
        const r2 = await fetch('/api/upload',{method:'POST',body:fd2})
        if (!r2.ok) throw new Error('Video upload failed')
        videoUrl = (await r2.json()).url
      }
      // create product
      const prod = {
        name: newGoat.name,
        description: newGoat.description,
        price: Number(newGoat.price),
        quantity: Number(newGoat.quantity),
        gender: newGoat.gender,
        images: urls,
        ...(videoUrl && { video: videoUrl })
      }
      const pr = await fetch('/api/products',{
        method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(prod)
      })
      if (!pr.ok) throw new Error(await pr.text())
      const { _id } = await pr.json()
      // attach to auction
      const newItems = [...items, _id]
      setItems(newItems)
      // update auction
      await fetch(`/api/auctions/${id}`,{
        method:'PUT', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ ...form, reservePrice: Number(form.reservePrice), items: newItems })
      })
      setMessage('Goat added')
      setNewGoat({ name:'', description:'', price:'', quantity:'', gender:'Buck' })
      setImages([])
      setVideo(null)
    } catch(err) {
      console.error(err)
      setMessage(`Error: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  function removeGoat(goatId) {
    const filtered = items.filter(i => i !== goatId)
    setItems(filtered)
    // update on server
    fetch(`/api/auctions/${id}`,{
      method:'PUT', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ ...form, reservePrice: Number(form.reservePrice), items: filtered })
    }).then(fetchAuction).catch(console.error)
  }

  if (loading) return <p>Loading…</p>

  return (
    <>
      <Head><title>Manage Auction</title></Head>
      <main className="container py-5">
        <h2>Manage Auction: {auction?.title}</h2>
        {message && <div className="alert alert-info">{message}</div>}

        {/* Details Form */}
        <form onSubmit={saveDetails} className="mb-5">
          <div className="row g-3">
            <div className="col-md-6">
              <input
                className="form-control"
                value={form.title}
                onChange={e => setForm(f => ({...f,title:e.target.value}))}
                required placeholder="Title"
              />
            </div>
            <div className="col-md-6">
              <input
                className="form-control"
                value={form.location}
                onChange={e => setForm(f => ({...f,location:e.target.value}))}
                placeholder="Location"
              />
            </div>
            <div className="col-md-6">
              <input
                type="datetime-local"
                className="form-control"
                value={form.startTime}
                onChange={e => setForm(f => ({...f,startTime:e.target.value}))}
                required
              />
            </div>
            <div className="col-md-6">
              <input
                type="datetime-local"
                className="form-control"
                value={form.endTime}
                onChange={e => setForm(f => ({...f,endTime:e.target.value}))}
                required
              />
            </div>
            <div className="col-md-4">
              <input
                type="number"
                className="form-control"
                value={form.reservePrice}
                onChange={e => setForm(f => ({...f,reservePrice:e.target.value}))}
                placeholder="Reserve Price"
              />
            </div>
            <div className="col-12">
              <button className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save Details'}
              </button>
              <Link href="/admin/auctions" legacyBehavior>
                <a className="btn btn-outline-secondary ms-3">Back to list</a>
              </Link>
            </div>
          </div>
        </form>

        {/* Add Goat */}
        <h4>Add Goat to Auction</h4>
        <form onSubmit={addGoat} className="mb-5">
          <div className="row g-3">
            <div className="col-md-3">
              <input
                className="form-control"
                value={newGoat.name}
                onChange={e => setNewGoat(g => ({...g,name:e.target.value}))}
                required placeholder="Name"
              />
            </div>
            <div className="col-md-3">
              <input
                className="form-control"
                value={newGoat.description}
                onChange={e => setNewGoat(g => ({...g,description:e.target.value}))}
                placeholder="Description"
              />
            </div>
            <div className="col-md-2">
              <input
                type="number"
                className="form-control"
                value={newGoat.price}
                onChange={e => setNewGoat(g => ({...g,price:e.target.value}))}
                required placeholder="Price"
              />
            </div>
            <div className="col-md-2">
              <input
                type="number"
                className="form-control"
                value={newGoat.quantity}
                onChange={e => setNewGoat(g => ({...g,quantity:e.target.value}))}
                required placeholder="Qty"
              />
            </div>
            <div className="col-md-2">
              <select
                className="form-select"
                value={newGoat.gender}
                onChange={e => setNewGoat(g => ({...g,gender:e.target.value}))}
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
                onChange={e => setImages([...e.target.files])}
                required
              />
            </div>
            <div className="col-md-3">
              <input
                type="file"
                accept="video/*"
                className="form-control"
                onChange={e => setVideo(e.target.files[0]||null)}
              />
            </div>
            <div className="col-md-1 d-grid">
              <button type="submit" className="btn btn-success" disabled={saving}>
                +
              </button>
            </div>
          </div>
        </form>

        {/* Current Goats */}
        <h5>Goats in Auction ({items.length})</h5>
        <ul className="list-group">
          {items.length > 0 ? items.map(pid => (
            <li key={pid} className="list-group-item d-flex justify-content-between">
              {pid}
              <button
                className="btn btn-sm btn-outline-danger"
                onClick={() => removeGoat(pid)}
              >Remove</button>
            </li>
          )) : <li className="list-group-item">No goats added yet</li>}
        </ul>
      </main>
    </>
  )
}
