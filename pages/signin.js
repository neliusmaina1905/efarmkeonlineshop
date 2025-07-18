// pages/signin.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useContext } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../context/AuthContext'

export default function SignIn() {
  const router    = useRouter()
  const { signIn } = useContext(AuthContext)

  const [form, setForm]     = useState({ email: '', password: '' })
  const [error, setError]   = useState('')
  const [loading, setLoading] = useState(false)

  function handleChange(e) {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const res = await fetch('/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.email.trim().toLowerCase(),
          password: form.password
        }),
      })

      const payload = await res.json()
      if (!res.ok) {
        // API always returns { error } on failure
        throw new Error(payload.error || 'Sign‑in failed')
      }

      // { token, user }
      signIn({ token: payload.token, user: payload.user })
      router.push('/products')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Head>
        <title>Sign In • EfarmerKE</title>
        <meta name="viewport" content="width=device-width,initial-scale=1" />
      </Head>

      <div className="container py-3 text-end">
        <Link href="/" legacyBehavior>
          <a className="btn btn-success">← Home</a>
        </Link>
      </div>

      <div
        className="d-flex justify-content-center align-items-center"
        style={{ minHeight: '80vh' }}
      >
        <div className="col-11 col-md-6 col-lg-4">
          <div className="card shadow-sm">
            <div className="card-body">
              <h3 className="card-title text-center mb-4">Sign In</h3>

              {error && <div className="alert alert-danger">{error}</div>}

              <form onSubmit={handleSubmit}>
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

                <button
                  type="submit"
                  className="btn btn-success w-100"
                  disabled={loading}
                >
                  {loading ? 'Signing In…' : 'Sign In'}
                </button>
              </form>

              <p className="text-center mt-3">
                Don’t have an account?{' '}
                <Link href="/signup" legacyBehavior>
                  <a className="text-success">Sign Up</a>
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
