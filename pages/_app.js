// pages/_app.js
import 'bootstrap/dist/css/bootstrap.min.css'
import { AuthProvider, AuthContext } from '../context/AuthContext'
import { useContext, useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/router'

// It is fine to import Elements; do NOT load Stripe here
import { Elements } from '@stripe/react-stripe-js'

function MyApp({ Component, pageProps }) {
  const router = useRouter()
  const [stripePromise, setStripePromise] = useState(null) // Promise | null

  // ✅ Do NOT load/wrap Stripe for admin routes (prevents the crash)
  const isAdminRoute = router.pathname.startsWith('/admin')

  // OPTIONAL: If you want Stripe ONLY on checkout pages, use this instead:
  // const stripeEnabled = !isAdminRoute && ['/checkout', '/pay', '/cart'].includes(router.pathname)
  const stripeEnabled = !isAdminRoute

  // Lazy + guarded Stripe init (only once, only if key exists AND route needs Stripe)
  useEffect(() => {
    let mounted = true

    if (!stripeEnabled) {
      // Ensure Stripe is not initialized on disabled routes
      setStripePromise(null)
      return () => {
        mounted = false
      }
    }

    ;(async () => {
      try {
        const { default: getStripe } = await import('@/lib/getStripe')
        const p = getStripe() // returns Promise or null
        if (mounted) setStripePromise(p || null)
      } catch {
        // If lib not available or any issue, run without Stripe
        if (mounted) setStripePromise(null)
      }
    })()

    return () => {
      mounted = false
    }
  }, [stripeEnabled])

  const appTree = (
    <AuthProvider>
      <Layout>
        <Component {...pageProps} />
      </Layout>
    </AuthProvider>
  )

  // Only wrap with <Elements> when:
  // 1) Stripe is enabled for this route, AND
  // 2) we actually have a Stripe promise
  return stripeEnabled && stripePromise ? (
    <Elements stripe={stripePromise}>{appTree}</Elements>
  ) : (
    appTree
  )
}

function Layout({ children }) {
  const { user, signOut } = useContext(AuthContext)
  const [cartCount, setCartCount] = useState(0)
  const CART_KEY = 'efarmerke_cart'
  const router = useRouter()

  const asset = (p) => `${router.basePath || ''}${p}`

  useEffect(() => {
    if (typeof window !== 'undefined') {
      import('bootstrap/dist/js/bootstrap.bundle.min').catch(err =>
        console.error('Bootstrap JS load failed', err)
      )
    }
  }, [])

  useEffect(() => {
    fetch('/api/analytics/visit', { method: 'POST' }).catch(console.error)
  }, [])

  const updateCartCount = () => {
    if (typeof window === 'undefined') return

    let cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]')
    const now = Date.now()
    const valid = []

    cart.forEach(item => {
      if (!item.reservedUntil || new Date(item.reservedUntil).getTime() > now) {
        valid.push(item)
      } else {
        fetch('/api/products/release', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: item.id })
        }).catch(console.error)
      }
    })

    if (valid.length !== cart.length) {
      localStorage.setItem(CART_KEY, JSON.stringify(valid))
      cart = valid
    }

    const total = Array.isArray(cart)
      ? cart.reduce((s, i) => s + (i.quantity || 0), 0)
      : 0

    setCartCount(total)
  }

  useEffect(() => {
    updateCartCount()
    const iv = setInterval(updateCartCount, 1000)
    return () => clearInterval(iv)
  }, [])

  const isAdminRoute = router.pathname.startsWith('/admin')

  return (
    <>
      <nav className="navbar navbar-expand-lg" style={{ backgroundColor: '#001f3f' }}>
        <div className="container-fluid">
          {!isAdminRoute && (
            <Link href="/" legacyBehavior>
              <a className="navbar-brand text-white fw-bold d-inline-flex align-items-center">
                <span>EfarmerKE</span>
                <span className="ms-2 d-inline-flex align-items-center">
                  <Image
                    src={asset('/logo.png')}
                    alt="EfarmerKE Logo"
                    width={20}
                    height={20}
                    priority
                  />
                </span>
              </a>
            </Link>
          )}

          <div className="ms-auto d-flex align-items-center">
            {user ? (
              <>
                <span className="navbar-text text-white me-3">
                  Hello, {user?.name || 'User'}
                </span>

                <Link href="/profile" legacyBehavior>
                  <a className="btn btn-outline-light me-2">Profile</a>
                </Link>

                <Link href="/cart" legacyBehavior>
                  <a className="btn btn-outline-light me-2">Cart ({cartCount})</a>
                </Link>

                <Link href="/orders" legacyBehavior>
                  <a className="btn btn-outline-light me-2">My Orders</a>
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
                    <a className="btn btn-success me-2">Sign Up</a>
                  </Link>
                </>
              )
            )}

            {/* Baringo County logo on far right, same line as Sign In / Sign Up */}
            {!isAdminRoute && (
              <div className="ms-3 d-none d-sm-flex align-items-center">
                <Image
                  src={asset('/Baring county logo.png')}
                  alt="Baringo County Logo"
                  width={40}
                  height={40}
                />
              </div>
            )}
          </div>
        </div>
      </nav>

      <main className="container-fluid p-0">{children}</main>
    </>
  )
}

export default MyApp
