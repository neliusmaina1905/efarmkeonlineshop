// pages/auth/signin.js
import Head from 'next/head'
import { getCsrfToken, signIn } from 'next-auth/react'
import { useState } from 'react'
import { useRouter } from 'next/router'

export default function SignIn({ csrfToken }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const res = await signIn('credentials', {
      redirect: false,
      email,
      password,
      // after login you can change this to `/admin` or `/subadmin`
      callbackUrl: router.query.callbackUrl || '/',
    })

    setLoading(false)

    if (res.error) {
      setError('Invalid email or password')
    } else if (res.url) {
      router.push(res.url)
    }
  }

  return (
    <>
      <Head>
        <title>Sign In • EfarmerKE</title>
      </Head>

      <main className="container py-5" style={{ maxWidth: 480 }}>
        <h2 className="mb-4 text-center">Sign In</h2>

        {error && <div className="alert alert-danger">{error}</div>}

        <form onSubmit={handleSubmit}>
          {/* NextAuth CSRF token */}
          <input name="csrfToken" type="hidden" defaultValue={csrfToken} />

          <div className="mb-3">
            <label className="form-label">Email</label>
            <input
              type="email"
              className="form-control"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Password</label>
            <input
              type="password"
              className="form-control"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="current-password"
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

// This gives us the CSRF token for the credentials form
export async function getServerSideProps(context) {
  const csrfToken = await getCsrfToken(context)
  return { props: { csrfToken } }
}
