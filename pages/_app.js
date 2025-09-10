// pages/_app.js
import 'bootstrap/dist/css/bootstrap.min.css'
import { AuthProvider, AuthContext } from '../context/AuthContext'
import { useContext, useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/router'

// Stripe
import { Elements } from '@stripe/react-stripe-js'
import { loadStripe } from '@stripe/stripe-js'
const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)

function MyApp({ Component, pageProps }) {
  return (
    <AuthProvider>
      <Elements stripe={stripePromise}>
        <Layout>
          <Component {...pageProps} />
        </Layout>
      </Elements>
    </AuthProvider>
  )
}

function Layout({ children }) {
  const { user, signOut } = useContext(AuthContext)
  const [cartCount, setCartCount] = useState(0)
  const CART_KEY = 'efarmerke_cart'
  const router = useRouter()

  // basePath-safe asset helper (in case you deploy under a subpath)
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
                {/* tiny logo placed AFTER the name */}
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
                  Hello, {user.name}
                </span>
                <Link href="/profile" legacyBehavior>
                  <a className="btn btn-outline-light me-2">Profile</a>
                </Link>
                <Link href="/cart" legacyBehavior>
                  <a className="btn btn-outline-light me-2">
                    Cart ({cartCount})
                  </a>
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
