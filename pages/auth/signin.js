// pages/auth/signin.js
import { useState } from 'react'
import { useRouter } from 'next/router'
import { signIn, getSession } from 'next-auth/react'
import Head from 'next/head'

export default function SignInPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const res = await signIn('credentials', {
        redirect: false,    // we will redirect manually
        email,
        password,
      })

      if (!res || res.error) {
        setError('Invalid email or password')
        setLoading(false)
        return
      }

      // Fetch the session to know the user role
      const session = await getSession()
      const role = session?.user?.role || 'subadmin'

      // Optional: respect callbackUrl if present and user is admin
      const callbackUrl =
        typeof router.query.callbackUrl === 'string'
          ? router.query.callbackUrl
          : null

      if (role === 'admin') {
        if (callbackUrl) {
          router.push(callbackUrl)
        } else {
          router.push('/admin/auctions')        // admin landing page
        }
      } else {
        // Default for sub-admins: go to their field-entry / auction page
        router.push('/subadmin/auctions')       // we’ll build this next
      }
    } catch (err) {
      console.error(err)
      setError('Server error, please try again.')
      setLoading(false)
    }
  }

  return (
    <>
      <Head>
        <title>Sign In • EfarmerKE</title>
      </Head>

      <nav className="navbar navbar-expand-lg" style={{ backgroundColor: '#001f3f' }}>
        <div className="container-fluid">
          <a href="/" className="navbar-brand text-white">
            EfarmerKE
          </a>
        </div>
      </nav>

      <main className="container py-5" style={{ maxWidth: 480 }}>
        <h2 className="mb-4 text-center">Sign In</h2>

        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="mb-3">
            <label className="form-label">Email</label>
            <input
              type="email"
              className="form-control"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Password</label>
            <input
              type="password"
              className="form-control"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary w-100"
            disabled={loading}
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      </main>
    </>
  )
}
