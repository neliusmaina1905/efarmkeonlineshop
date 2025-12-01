// pages/farmer/auction-upload/[token].js
import Head from 'next/head'
import { useState } from 'react'

export default function FarmerUploadPage({
  auctionTitle,
  token,
  phoneMasked,
}) {
  const [phone, setPhone]         = useState('')
  const [verified, setVerified]   = useState(false)
  const [error, setError]         = useState('')
  const [saving, setSaving]       = useState(false)
  const [success, setSuccess]     = useState('')
  const [form, setForm]           = useState({
    name: '',
    gender: '',
    ageRange: '',
    price: '',
    imageUrl: '',
    description: '',
  })

  const handleVerify = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    try {
      const res = await fetch(`/api/farmer/auction-upload/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Phone not accepted')
      }
      setVerified(true)
      setSuccess('Phone number verified. You can now upload goats.')
    } catch (err) {
      setError(err.message)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setSaving(true)

    try {
      const payload = {
        phone,
        name: form.name,
        gender: form.gender,
        ageRange: form.ageRange,
        price: form.price,
        imageUrl: form.imageUrl,
        description: form.description,
      }

      const res = await fetch(`/api/farmer/auction-upload/${token}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Could not save goat')
      }

      setSuccess('Goat submitted for approval. You can add another goat.')
      setForm({
        name: '',
        gender: '',
        ageRange: '',
        price: '',
        imageUrl: '',
        description: '',
      })
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Head>
        <title>Upload Goats • {auctionTitle}</title>
      </Head>
      <main className="container py-4">
        <h3 className="mb-3">Upload Goats for {auctionTitle}</h3>

        <p className="text-muted">
          This link is for <strong>approved farmers only</strong>.  
          Enter the phone number that was registered with the auction
          (ending with {phoneMasked}) to continue.
        </p>

        {error && <div className="alert alert-danger">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        {!verified && (
          <form onSubmit={handleVerify} className="mb-4">
            <div className="mb-3">
              <label className="form-label">Phone number</label>
              <input
                type="tel"
                className="form-control"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="07xxxxxxxx or 2547xxxxxxxxx"
                required
              />
            </div>
            <button className="btn btn-primary" type="submit">
              Verify phone
            </button>
          </form>
        )}

        {verified && (
          <>
            <hr />
            <h5 className="mb-2">Add a goat (one picture per goat)</h5>
            <p className="text-muted">
              Please upload <strong>one clear picture per goat</strong>.
              Do <strong>not</strong> upload group photos with many goats in one image.
              Each submission below represents <strong>one lot</strong> that buyers will
              see individually in the online marketplace.
            </p>

            <form onSubmit={handleSubmit}>
              <div className="row g-3">
                <div className="col-md-4">
                  <label className="form-label">Goat name / tag (optional)</label>
                  <input
                    className="form-control"
                    value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Doe #12"
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label">Gender</label>
                  <select
                    className="form-select"
                    value={form.gender}
                    onChange={e => setForm(f
