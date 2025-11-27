// pages/subadmin/register.js
import { useRouter } from 'next/router'
import { useState } from 'react'
import Head from 'next/head'

export default function SubadminRegister() {
  const router = useRouter()
  const { token } = router.query

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirm: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const onChange = (e) =>
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!token) {
      setError('Invalid or missing invite token. Please use the invite link you were sent.')
      return
    }
    if (!form.name.trim()) {
      setError('Name is required.')
      return
    }
    if (!form.email.trim()) {
      setError('Email is required.')
      return
    }
    if (!form.password) {
      setError('Password is required.')
      return
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/subadmins/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Registration failed')
      }
      setSuccess(data.message || 'Account created. You can now log in.')
      setForm({ name: '', email: '', password: '', confirm: '' })
    } catch (e) {
      console.error(e)
      setError(e.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Head>
        <title>Sub-admin Registration</title>
        <link
          href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css"
          rel="stylesheet"
        />
      </Head>

      <main className="container py-5" style={{ maxWidth: 600 }}>
        <h2 className="mb-3">Sub-admin Registration</h2>

        {!token && (
          <div className="alert alert-warning">
            No invite token found in the URL. Make sure you opened the link sent by the admin.
          </div>
        )}

        {error && <div className="alert alert-danger">{error}</div>}
        {success && (
          <div className="alert alert-success">
            {success}
            <div className="mt-2 small">
              You can now log in using the normal login page.
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-3">
          <div className="mb-3">
            <label className="form-label">Full name</label>
            <input
              name="name"
              className="form-control"
              value={form.name}
              onChange={onChange}
              required
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Email (must match invite)</label>
            <input
              type="email"
              name="email"
              className="form-control"
              value={form.email}
              onChange={onChange}
              required
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Password</label>
            <input
              type="password"
              name="password"
              className="form-control"
              value={form.password}
              onChange={onChange}
              required
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Confirm password</label>
            <input
              type="password"
              name="confirm"
              className="form-control"
              value={form.confirm}
              onChange={onChange}
              required
            />
          </div>

          <button
            className="btn btn-primary"
            type="submit"
            disabled={submitting}
          >
            {submitting ? 'Creating account…' : 'Register as Sub-admin'}
          </button>
        </form>
      </main>
    </>
  )
}
