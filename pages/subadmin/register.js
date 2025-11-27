// pages/subadmin/register.js
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'

export default function SubadminRegister() {
  const router = useRouter()
  const { token: queryToken } = router.query

  const [token, setToken] = useState('')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  // Validate token and load invite email
  useEffect(() => {
    if (!router.isReady) return
    if (!queryToken || typeof queryToken !== 'string') {
      setError('Missing invite token. Please open the full link you received.')
      setLoading(false)
      return
    }

    const t = queryToken
    setToken(t)

    async function validate() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/subadmins/register?token=${encodeURIComponent(t)}`)
        const data = await res.json()
        if (!res.ok) {
          throw new Error(data.error || 'Invalid or expired invite link')
        }
        setEmail(data.email)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    validate()
  }, [router.isReady, queryToken])

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    if (password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/subadmins/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          name,
          phone,
          password,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Could not complete registration')
      }

      setSuccess('Account created successfully. You can now log in.')
      // Optional: redirect to your login page after a short delay
      // setTimeout(() => router.push('/auth/signin'), 2000)
    } catch (err) {
      setError(err.message)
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

      <main className="container py-5" style={{ maxWidth: '600px' }}>
        <h2 className="mb-4 text-center">Field / Sub-admin Signup</h2>

        {loading ? (
          <p>Validating invitation…</p>
        ) : error ? (
          <div className="alert alert-danger">
            {error}
          </div>
        ) : (
          <>
            {success && (
              <div className="alert alert-success">
                {success}{' '}
                {/* Adjust this link if your login page path is different */}
                <span>
                  Go to{' '}
                  <Link href="/auth/signin" className="alert-link">
                    login
                  </Link>
                  .
                </span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="mb-3">
                <label className="form-label">Email (from invite)</label>
                <input
                  type="email"
                  className="form-control"
                  value={email}
                  disabled
                  readOnly
                />
              </div>

              <div className="mb-3">
                <label className="form-label">Full Name</label>
                <input
                  type="text"
                  className="form-control"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Enter your full name"
                  required
                />
              </div>

              <div className="mb-3">
                <label className="form-label">Phone Number</label>
                <input
                  type="tel"
                  className="form-control"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="e.g. 07xx xxx xxx"
                />
              </div>

              <div className="mb-3">
                <label className="form-label">Password</label>
                <input
                  type="password"
                  className="form-control"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                />
              </div>

              <div className="mb-4">
                <label className="form-label">Confirm Password</label>
                <input
                  type="password"
                  className="form-control"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary w-100"
                disabled={submitting}
              >
                {submitting ? 'Creating account…' : 'Create Account'}
              </button>
            </form>
          </>
        )}
      </main>
    </>
  )
}
