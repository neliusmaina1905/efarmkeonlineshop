// pages/admin/promotions.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'

export default function AdminPromotions() {
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('codes')
  const [codes, setCodes] = useState([])
  const [featured, setFeatured] = useState([])
  const [announcements, setAnnouncements] = useState([])

  const [newCode, setNewCode] = useState({ code: '', discount: '', expires: '' })
  const [newFeatured, setNewFeatured] = useState({ productId: '' })
  const [newAnn, setNewAnn] = useState({ title: '', message: '' })

  // NEW: edit state
  const [editingId, setEditingId] = useState(null)
  const [editAnn, setEditAnn] = useState({ title: '', message: '' })

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/promotions')
        const data = await res.json()
        setCodes(data.codes || [])
        setFeatured(data.featured || [])
        setAnnouncements(data.announcements || [])
      } catch (err) {
        console.error(err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const refreshCodes = async () => {
    const res = await fetch('/api/promotions/codes')
    setCodes(await res.json())
  }
  const refreshFeatured = async () => {
    const res = await fetch('/api/promotions/featured')
    setFeatured(await res.json())
  }
  const refreshAnnouncements = async () => {
    const res = await fetch('/api/promotions/announcements')
    setAnnouncements(await res.json())
  }

  const handleAddCode = async e => {
    e.preventDefault()
    await fetch('/api/promotions/codes', {
      method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(newCode)
    })
    setNewCode({ code: '', discount: '', expires: '' })
    refreshCodes()
  }
  const handleAddFeatured = async e => {
    e.preventDefault()
    await fetch('/api/promotions/featured', {
      method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(newFeatured)
    })
    setNewFeatured({ productId: '' })
    refreshFeatured()
  }
  const handleAddAnn = async e => {
    e.preventDefault()
    await fetch('/api/promotions/announcements', {
      method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(newAnn)
    })
    setNewAnn({ title: '', message: '' })
    refreshAnnouncements()
  }

  // NEW: start editing
  const startEdit = (a) => {
    setEditingId(a._id)
    setEditAnn({ title: a.title, message: a.message })
  }

  // NEW: cancel editing
  const cancelEdit = () => {
    setEditingId(null)
    setEditAnn({ title: '', message: '' })
  }

  // NEW: save update
  const saveEdit = async (id) => {
    await fetch(`/api/promotions/announcements/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(editAnn),
    })
    cancelEdit()
    refreshAnnouncements()
  }

  // NEW: delete
  const deleteAnn = async (id) => {
    const ok = window.confirm('Delete this announcement?')
    if (!ok) return
    await fetch(`/api/promotions/announcements/${id}`, { method: 'DELETE' })
    // if the one being edited is deleted, reset edit state
    if (editingId === id) cancelEdit()
    refreshAnnouncements()
  }

  if (loading) return <div className="text-center py-5"><div className="spinner-border text-primary" /></div>

  return (
    <>
      <Head>
        <title>Manage Promotions • EfarmerKE Admin</title>
        <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet" />
      </Head>

      <nav className="navbar navbar-dark" style={{ backgroundColor: '#001f3f' }}>
        <div className="container-fluid">
          <Link href="/admin" className="navbar-brand text-white">EfarmerKE Admin</Link>
        </div>
      </nav>

      <main className="container py-5">
        <h2 className="mb-4 text-primary">Promotions & Content</h2>

        <ul className="nav nav-tabs mb-4">
          <li className="nav-item">
            <button
              className={`nav-link ${activeTab==='codes'?'active':''}`}
              onClick={()=>setActiveTab('codes')}
            >Discount Codes</button>
          </li>
          <li className="nav-item">
            <button
              className={`nav-link ${activeTab==='featured'?'active':''}`}
              onClick={()=>setActiveTab('featured')}
            >Featured Products</button>
          </li>
          <li className="nav-item">
            <button
              className={`nav-link ${activeTab==='announcements'?'active':''}`}
              onClick={()=>setActiveTab('announcements')}
            >Announcements</button>
          </li>
        </ul>

        {activeTab==='codes' && (
          <div>
            <form className="row g-3 mb-4" onSubmit={handleAddCode}>
              <div className="col-md-3">
                <input placeholder="Code" className="form-control" value={newCode.code}
                  onChange={e=>setNewCode(f=>({...f,code:e.target.value}))} required />
              </div>
              <div className="col-md-3">
                <input placeholder="Discount (%)" className="form-control" value={newCode.discount}
                  onChange={e=>setNewCode(f=>({...f,discount:e.target.value}))} required />
              </div>
              <div className="col-md-3">
                <input type="date" className="form-control" value={newCode.expires}
                  onChange={e=>setNewCode(f=>({...f,expires:e.target.value}))} required />
              </div>
              <div className="col-md-3">
                <button className="btn btn-success w-100">Add Code</button>
              </div>
            </form>
            <table className="table table-striped">
              <thead className="table-dark"><tr><th>Code</th><th>Discount</th><th>Expires</th></tr></thead>
              <tbody>{codes.map(c=>(
                <tr key={c._id}><td>{c.code}</td><td>{c.discount}%</td><td>{new Date(c.expires).toLocaleDateString()}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}

        {activeTab==='featured' && (
          <div>
            <form className="row g-3 mb-4" onSubmit={handleAddFeatured}>
              <div className="col-md-9">
                <input placeholder="Product ID" className="form-control" value={newFeatured.productId}
                  onChange={e=>setNewFeatured({productId:e.target.value})} required />
              </div>
              <div className="col-md-3">
                <button className="btn btn-success w-100">Add Featured</button>
              </div>
            </form>
            <ul className="list-group">
              {featured.map(f=>(<li key={f._id} className="list-group-item">{f.productId}</li>))}
            </ul>
          </div>
        )}

        {activeTab==='announcements' && (
          <div>
            {/* Create new */}
            <form onSubmit={handleAddAnn} className="mb-4">
              <div className="mb-3">
                <input placeholder="Title" className="form-control" value={newAnn.title}
                  onChange={e=>setNewAnn(a=>({...a,title:e.target.value}))} required />
              </div>
              <div className="mb-3">
                <textarea placeholder="Message" rows={3} className="form-control" value={newAnn.message}
                  onChange={e=>setNewAnn(a=>({...a,message:e.target.value}))} required />
              </div>
              <button className="btn btn-success">Post Announcement</button>
            </form>

            {/* List + edit/delete */}
            <ul className="list-group">
              {announcements.map(a => (
                <li key={a._id} className="list-group-item">
                  {editingId === a._id ? (
                    <div>
                      <div className="mb-2">
                        <input
                          className="form-control"
                          value={editAnn.title}
                          onChange={e=>setEditAnn(s=>({...s, title: e.target.value}))}
                          placeholder="Title"
                          required
                        />
                      </div>
                      <div className="mb-2">
                        <textarea
                          className="form-control"
                          rows={3}
                          value={editAnn.message}
                          onChange={e=>setEditAnn(s=>({...s, message: e.target.value}))}
                          placeholder="Message"
                          required
                        />
                      </div>
                      <div className="d-flex gap-2">
                        <button className="btn btn-primary" onClick={()=>saveEdit(a._id)}>Save</button>
                        <button className="btn btn-outline-secondary" onClick={cancelEdit}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="d-flex justify-content-between align-items-start">
                      <div>
                        <strong>{a.title}:</strong> {a.message}
                        <div className="small text-muted mt-1">
                          {a.createdAt ? `Posted ${new Date(a.createdAt).toLocaleString()}` : ''}
                        </div>
                      </div>
                      <div className="d-flex gap-2">
                        <button className="btn btn-sm btn-outline-primary" onClick={()=>startEdit(a)}>Edit</button>
                        <button className="btn btn-sm btn-outline-danger" onClick={()=>deleteAnn(a._id)}>Delete</button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
    </>
  )
}
