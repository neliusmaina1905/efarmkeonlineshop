//pages/admin/auctions/[id].js
import { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import Link from 'next/link'

export default function ManageAuction() {
  const router = useRouter()
  const { id } = router.query
  const [auction, setAuction] = useState(null)
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({
    title: '', description: '', location: '',
    startTime: '', endTime: '', reservePrice: ''
  })
  const [items, setItems] = useState([])
  // new-goat sub-form
  const [newGoat, setNewGoat] = useState({
    name:'', description:'', price:'', quantity:'', gender:'Buck'
  })
  const [images, setImages] = useState([])
  const [video, setVideo] = useState(null)
  const [msg, setMsg] = useState('')
  const [saving, setSaving] = useState(false)

  // load auction
  useEffect(() => {
    if (!id) return
    fetch(`/api/auctions/${id}`)
      .then(r=>{
        if(!r.ok) throw new Error('Not found')
        return r.json()
      })
      .then(a=>{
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
      })
      .catch(console.error)
      .finally(()=>setLoading(false))
  }, [id])

  const uploadFile = async f => {
    const fd = new FormData(); fd.append('file', f)
    const res = await fetch('/api/upload',{method:'POST',body:fd})
    if(!res.ok) throw new Error('Upload failed')
    return (await res.json()).url
  }

  // update auction details
  const saveAuction = async e => {
    e.preventDefault()
    setSaving(true); setMsg('')
    try {
      const payload = {
        ...form,
        reservePrice: Number(form.reservePrice),
        items
      }
      const res = await fetch(`/api/auctions/${id}`, {
        method: 'PUT',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify(payload)
      })
      if(!res.ok) throw new Error(await res.text())
      setMsg('Auction updated!')
    } catch(err) {
      setMsg(`Error: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // add one goat
  const addGoat = async e => {
    e.preventDefault()
    setSaving(true); setMsg('')
    try {
      // upload images
      const imgUrls = await Promise.all(images.map(uploadFile))
      // optional video
      const vidUrl = video ? await uploadFile(video) : undefined

      // create product
      const prod = {
        ...newGoat,
        price: Number(newGoat.price),
        quantity: Number(newGoat.quantity),
        gender: newGoat.gender,
        images: imgUrls,
        ...(vidUrl && {video:vidUrl})
      }
      const res = await fetch('/api/products',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify(prod)
      })
      if(!res.ok) throw new Error(await res.text())
      const { _id } = await res.json()
      setItems(prev => [...prev,_id])
      setMsg('Goat added!')
      // reset
      setNewGoat({name:'',description:'',price:'',quantity:'',gender:'Buck'})
      setImages([]); setVideo(null)
    } catch(err) {
      setMsg(`Error: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  if(loading) return <p>Loading…</p>

  return (
    <>
      <Head><title>Manage Auction • EfarmerKE</title></Head>
      <main className="container py-5">
        <h2>Manage: {auction?.title}</h2>
        {msg && <div className="alert alert-info">{msg}</div>}

        {/* Edit Auction Details */}
        <form onSubmit={saveAuction} className="mb-5">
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
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? 'Saving…' : 'Save Details'}
              </button>
            </div>
          </div>
        </form>

        {/* Add goats one-by-one */}
        <h4>Add Goat to Auction</h4>
        <form onSubmit={addGoat} className="mb-4">
          <div className="row g-3">
            <div className="col-md-3">
              <input
                className="form-control"
                placeholder="Name"
                value={newGoat.name}
                onChange={e=>setNewGoat(p=>({...p,name:e.target.value}))}
                required
              />
            </div>
            <div className="col-md-3">
              <input
                className="form-control"
                placeholder="Description"
                value={newGoat.description}
                onChange={e=>setNewGoat(p=>({...p,description:e.target.value}))}
              />
            </div>
            <div className="col-md-2">
              <input
                type="number"
                className="form-control"
                placeholder="Price"
                value={newGoat.price}
                onChange={e=>setNewGoat(p=>({...p,price:e.target.value}))}
                required
              />
            </div>
            <div className="col-md-2">
              <input
                type="number"
                className="form-control"
                placeholder="Qty"
                value={newGoat.quantity}
                onChange={e=>setNewGoat(p=>({...p,quantity:e.target.value}))}
                required
              />
            </div>
            <div className="col-md-2">
              <select
                className="form-select"
                value={newGoat.gender}
                onChange={e=>setNewGoat(p=>({...p,gender:e.target.value}))}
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
                onChange={e=>setImages([...e.target.files])}
                required
              />
            </div>
            <div className="col-md-3">
              <input
                type="file"
                accept="video/*"
                className="form-control"
                onChange={e=>setVideo(e.target.files[0]||null)}
              />
            </div>
            <div className="col-md-1 d-grid">
              <button
                type="submit"
                className="btn btn-success"
                disabled={prodSaving}
              >
                +
              </button>
            </div>
          </div>
        </form>

        {/* Current goats in auction */}
        <h5>Goats in Auction ({items.length})</h5>
        <ul className="list-group mb-5">
          {items.length
            ? items.map(pid => (
                <li key={pid} className="list-group-item d-flex justify-content-between">
                  {pid}
                  <button
                    className="btn btn-sm btn-outline-danger"
                    onClick={()=>setItems(prev=>prev.filter(x=>x!==pid))}
                  >
                    Remove
                  </button>
                </li>
              ))
            : <li className="list-group-item">No goats added yet</li>
          }
        </ul>

        <Link href="/admin/auctions" legacyBehavior>
          <a className="btn btn-outline-secondary">← Back to list</a>
        </Link>
      </main>
    </>
  )
}
