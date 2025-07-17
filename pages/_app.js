// pages/_app.js
import 'bootstrap/dist/css/bootstrap.min.css'
import { AuthProvider, AuthContext } from '../context/AuthContext'
import { useContext, useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'

function MyApp({ Component, pageProps }) {
  return (
    <AuthProvider>
      <Layout>
        <Component {...pageProps} />
      </Layout>
    </AuthProvider>
  )
}

function Layout({ children }) {
  const { user, signOut } = useContext(AuthContext)
  const [cartCount, setCartCount] = useState(0)
  const router = useRouter()
  const CART_KEY = 'efarmerke_cart'
  const isAdminRoute = router.pathname.startsWith('/admin')

  // ———————————————————————————————————————————————————————————
  // 1️⃣ Record a “visit” via POST on initial load and on each route change
  // ———————————————————————————————————————————————————————————
  useEffect(() => {
    const recordVisit = async () => {
      try {
        // build an absolute URL so we never end up at e.g. "/admin/visit"
        const url = `${window.location.origin}/api/analytics/visit`
        console.debug('[Analytics] POST visit →', url)
        const res = await fetch(url, { method: 'POST' })
        if (!res.ok) {
          console.error('[Analytics] visit failed:', res.status, await res.text())
        }
      } catch (err) {
        console.error('[Analytics] visit error:', err)
      }
    }

    // fire on first load...
    recordVisit()

    // ...and on every client-side navigation
    router.events.on('routeChangeComplete', recordVisit)
    return () => {
      router.events.off('routeChangeComplete', recordVisit)
    }
  }, [router.events])

  // ———————————————————————————————————————————————————————————
  // 2️⃣ Poll localStorage for cart, release expired reservations, update count
  // ———————————————————————————————————————————————————————————
  const updateCartCount = () => {
    if (typeof window === 'undefined') return
    let cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]')
    const now = Date.now()
    const valid = []

    for (const item of cart) {
      if (!item.reservedUntil || new Date(item.reservedUntil).getTime() > now) {
        valid.push(item)
      } else {
        fetch('/api/products/release', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: item.id })
        }).catch(console.error)
      }
    }

    if (valid.length !== cart.length) {
      localStorage.setItem(CART_KEY, JSON.stringify(valid))
      cart = valid
    }

    setCartCount(cart.reduce((sum, i) => sum + (i.quantity || 0), 0))
  }

  useEffect(() => {
    updateCartCount()
    const iv = setInterval(updateCartCount, 1000)
    return () => clearInterval(iv)
  }, [])

  // ———————————————————————————————————————————————————————————
  // Render
  // ———————————————————————————————————————————————————————————
  return (
    <>
      <nav className="navbar navbar-expand-lg" style={{ backgroundColor: '#001f3f' }}>
        <div className="container-fluid">
          {!isAdminRoute && (
            <Link href="/" legacyBehavior>
              <a className="navbar-brand text-white fw-bold">EfarmerKE</a>
            </Link>
          )}

          <div className="ms-auto d-flex align-items-center">
            {user ? (
              <>
                <span className="navbar-text text-white me-3">
                  Hello, {user.name}
                </span>
                <Link href="/profile" legacyBehavior>
                  <a className="btn btn-outline-light me-2">Profile</a>
                </Link>
                <Link href="/cart" legacyBehavior>
                  <a className="btn btn-outline-light me-2">Cart ({cartCount})</a>
                </Link>
                <button className="btn btn-outline-danger" onClick={signOut}>
                  Sign Out
                </button>
              </>
            ) : (
              !isAdminRoute && (
                <>
                  <Link href="/signin" legacyBehavior>
                    <a className="nav-link text-info me-2">Sign In</a>
                  </Link>
                  <Link href="/signup" legacyBehavior>
                    <a className="btn btn-success">Sign Up</a>
                  </Link>
                </>
              )
            )}
          </div>
        </div>
      </nav>

      <main className="container-fluid p-0">{children}</main>
    </>
  )
}

export default MyApp
