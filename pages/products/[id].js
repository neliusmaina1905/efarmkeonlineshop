// pages/products/[id].js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useContext } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../../context/AuthContext'
import getNearestHub, { MAX_BY_HUB } from '../../lib/getNearestHub'

export default function ProductDetail({ product }) {
  if (!product) return null

  const { user } = useContext(AuthContext)
  const router = useRouter()
  const CART_KEY = 'efarmerke_cart'

  // nearest-hub info
  const [hubName, setHubName]       = useState('')
  const [distanceKm, setDistanceKm] = useState(0)
  // null means "no hub cap yet" (e.g., no county chosen)
  const [maxGoats, setMaxGoats]     = useState(null)

  const [reservedUntil, setReservedUntil] = useState(product.reservedUntil)
  const [quantity, setQuantity]           = useState(1)

  // On mount: load county from localStorage and compute hub info
  useEffect(() => {
    if (typeof window === 'undefined') return

    const county = localStorage.getItem('efarmerke_county')
    if (!county) {
      setHubName('')
      setDistanceKm(0)
      setMaxGoats(null) // no cap until user selects county
      return
    }

    try {
      const info = getNearestHub(county)
      setHubName(info.hub)
      setDistanceKm(info.distKm)
      setMaxGoats(MAX_BY_HUB[info.hub] ?? null)
    } catch (err) {
      console.error('getNearestHub failed', err)
      setHubName('')
      setDistanceKm(0)
      setMaxGoats(null)
    }
  }, [])

  // Derive the effective cap (minimum of hub cap and available stock)
  const hubCap   = maxGoats == null ? Infinity : maxGoats
  const stockCap = Number.isFinite(product.quantity) ? product.quantity : Infinity
  const limit    = Math.max(1, Math.min(hubCap, stockCap))

  const isReserved =
    !!reservedUntil && new Date(reservedUntil).getTime() > Date.now()

  async function addToCart() {
    if (typeof window === 'undefined') return

    if (!user) {
      const next = encodeURIComponent(`/products/${product._id}`)
      return router.push(`/signin?next=${next}`)
    }

    if (quantity > limit) {
      return alert(`Max ${limit} goats allowed${hubName ? ` (nearest hub: ${hubName})` : ''}.`)
    }

    // update local cart
    const raw = localStorage.getItem(CART_KEY) || '[]'
    const cart = JSON.parse(raw)
    const idx  = cart.findIndex(i => i.id === product._id)

    const item = {
      id:        product._id,
      name:      product.name,
      gender:    product.gender || '',
      ageRange:  product.ageRange || '',
      price:     product.price,
      image:     product.images?.[0] || '',
      quantity,
    }

    if (idx > -1) {
      cart[idx] = item
    } else {
      cart.push(item)
    }

    localStorage.setItem(CART_KEY, JSON.stringify(cart))

    // reserve on server for 5 minutes
    try {
      const res = await fetch('/api/products/reserve', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ id: product._id, expiresIn: 300 }),
      })
      if (res.ok) {
        const { reservedUntil: iso } = await res.json()
        setReservedUntil(iso)
      }
    } catch (err) {
      console.error('reserve failed', err)
    }

    alert(`Added ${quantity} goat(s) to cart—and reserved for 5 minutes!`)
  }

  return (
    <>
      <Head>
        <title>{product.name} • EfarmerKE</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="container py-4">
        <Link href="/products" legacyBehavior>
          <a className="btn btn-outline-primary mb-3">← Back to Listings</a>
        </Link>

        {hubName ? (
          <p className="text-muted mb-3">
            Nearest hub: <strong>{hubName}</strong> — {distanceKm.toFixed(1)} km away &ndash; max{' '}
            <strong>{maxGoats}</strong> goats
          </p>
        ) : (
          <small className="text-muted d-block mb-2">
            Tip: Select your county on the listings page to see your hub limit.
          </small>
        )}

        <div className="row g-4">
          <div className="col-md-6">
            <div id="prodCarousel" className="carousel slide" data-bs-ride="carousel">
              <div className="carousel-inner">
                {product.images.map((src, i) => (
                  <div key={i} className={`carousel-item ${i === 0 ? 'active' : ''}`}>
                    <img
                      src={src}
                      className="d-block w-100 rounded"
                      style={{ maxHeight: '400px', objectFit: 'cover' }}
                      alt={`${product.name} ${i + 1}`}
                    />
                  </div>
                ))}
              </div>
              {product.images.length > 1 && (
                <>
                  <button className="carousel-control-prev" type="button" data-bs-target="#prodCarousel" data-bs-slide="prev">
                    <span className="carousel-control-prev-icon" />
                  </button>
                  <button className="carousel-control-next" type="button" data-bs-target="#prodCarousel" data-bs-slide="next">
                    <span className="carousel-control-next-icon" />
                  </button>
                </>
              )}
            </div>

            {product.video && (
              <video controls className="w-100 rounded mt-3" style={{ maxHeight: '300px' }}>
                <source src={product.video} type="video/mp4" />
                Your browser does not support the video tag.
              </video>
            )}
          </div>

          <div className="col-md-6 d-flex flex-column">
            <h1 className="mb-3">{product.name}</h1>
            <p className="h4 text-success mb-4">KSH {product.price.toLocaleString()}</p>
            <p className="flex-grow-1">{product.description}</p>

            <div className="d-flex align-items-center mb-3">
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={quantity <= 1}
                onClick={() => setQuantity(q => Math.max(1, q - 1))}
              >
                –
              </button>
              <span className="mx-3">{quantity}</span>
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={quantity >= limit}
                onClick={() => setQuantity(q => Math.min(limit, q + 1))}
              >
                +
              </button>
            </div>

            {Number.isFinite(product.quantity) && (
              <small className="text-muted mb-2">
                In stock: <strong>{product.quantity}</strong>
                {maxGoats != null && <> • Hub limit: <strong>{maxGoats}</strong></>}
                {' '}• You can add up to <strong>{limit}</strong>
              </small>
            )}

            <button
              onClick={addToCart}
              disabled={isReserved || limit < 1}
              className="btn btn-success btn-lg mt-3"
            >
              {isReserved ? 'Reserved' : `Add ${quantity} to Cart`}
            </button>
            {isReserved && (
              <small className="text-muted mt-2">
                Reserved until {new Date(reservedUntil).toLocaleTimeString()}
              </small>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

export async function getServerSideProps({ params, req }) {
  const protocol = req.headers['x-forwarded-proto'] || 'http'
  const host     = req.headers['host']
  const baseUrl  = `${protocol}://${host}`

  const res = await fetch(`${baseUrl}/api/products/${params.id}`)
  if (!res.ok) return { notFound: true }
  const product = await res.json()

  return { props: { product } }
}
