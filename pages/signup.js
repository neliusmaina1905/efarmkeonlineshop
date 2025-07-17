// pages/signup.js
import Head from 'next/head'
import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/router'

export default function SignUp() {
  const router = useRouter()

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirm: ''
  })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [signedUp, setSignedUp] = useState(false)

  function handleChange(e) {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setNotice('')

    if (form.password !== form.confirm) {
      return setError('Passwords do not match')
    }

    setLoading(true)
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name:     form.name,
          email:    form.email,
          password: form.password
        })
      })

      if (!res.ok) {
        const { error: msg } = await res
          .json()
          .catch(() => ({ error: res.statusText }))
        throw new Error(msg || 'Registration failed')
      }

      // successful sign‑up: show verification notice
      setSignedUp(true)
      setNotice(
        'Thanks for registering! A verification link has been sent to your email. ' +
        'Please verify your address before you can log in.'
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Head>
        <title>Sign Up • EfarmerKE</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="container py-3">
        <div className="text-end mb-3">
          <Link href="/" legacyBehavior>
            <a className="btn btn-success">← Home</a>
          </Link>
        </div>
      </div>

      <div
        className="d-flex justify-content-center align-items-center"
        style={{ minHeight: '80vh' }}
      >
        <div className="col-11 col-md-6 col-lg-4">
          <div className="card shadow-sm">
            <div className="card-body">
              <h3 className="card-title text-center mb-4">Sign Up</h3>

              {error && <div className="alert alert-danger">{error}</div>}
              {notice && <div className="alert alert-info">{notice}</div>}

              {!signedUp ? (
                <form onSubmit={handleSubmit}>
                  <div className="mb-3">
                    <label htmlFor="name" className="form-label">
                      Full Name
                    </label>
                    <input
                      type="text"
                      id="name"
                      name="name"
                      className="form-control"
                      required
                      disabled={loading}
                      value={form.name}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="mb-3">
                    <label htmlFor="email" className="form-label">
                      Email address
                    </label>
                    <input
                      type="email"
                      id="email"
                      name="email"
                      className="form-control"
                      required
                      disabled={loading}
                      value={form.email}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="mb-3">
                    <label htmlFor="password" className="form-label">
                      Password
                    </label>
                    <input
                      type="password"
                      id="password"
                      name="password"
                      className="form-control"
                      required
                      disabled={loading}
                      value={form.password}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="mb-3">
                    <label htmlFor="confirm" className="form-label">
                      Confirm Password
                    </label>
                    <input
                      type="password"
                      id="confirm"
                      name="confirm"
                      className="form-control"
                      required
                      disabled={loading}
                      value={form.confirm}
                      onChange={handleChange}
                    />
                  </div>

                  <button
                    type="submit"
                    className="btn btn-success w-100"
                    disabled={loading}
                  >
                    {loading ? 'Signing Up…' : 'Sign Up'}
                  </button>
                </form>
              ) : (
                <div className="d-grid gap-2">
                  <button
                    className="btn btn-primary"
                    onClick={() => router.push('/signin')}
                  >
                    Go to Sign In
                  </button>
                </div>
              )}

              <p className="text-center mt-3">
                Already have an account?{' '}
                <Link href="/signin" legacyBehavior>
                  <a className="text-success">Sign In</a>
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
