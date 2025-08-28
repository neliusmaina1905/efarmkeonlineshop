// pages/products/[id].js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useContext, useEffect } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../../context/AuthContext'

// ---- Delivery settings (single hub) ----
const HUB_NAME = 'Baringo Hub'
const TRANSPORT_PER_GOAT = 300 // KSh per goat
const MIN_GOATS = 1            // minimum order

// Minimal county list (add more if you like)
const COUNTIES = [
  'Baringo','Nairobi','Nakuru','Uasin Gishu','Kericho','Bomet','Narok','Laikipia','Elgeyo Marakwet','Bomet','Kiambu','Kajiado','Turkana','West Pokot','Samburu','Bungoma','Trans Nzoia','Embu','Kirinyaga','Nyeri','Murang’a','Nyandarua','Kisumu','Siaya','Homa Bay','Migori','Kisii','Nyamira','Mombasa','Kwale','Kilifi','Tana River','Lamu','Taita Taveta'
]

export default function ProductDetail({ product }) {
  if (!product) return null

  const { user } = useContext(AuthContext)
  const router   = useRouter()
  const CART_KEY = 'efarmerke_cart'

  // Treat missing source as 'catalog' (regular market)
  const isAuction = (product.source || 'catalog') === 'auction'

  // Load stored county (only relevant for auctions)
  const [county, setCounty]       = useState('')
  const [askCounty, setAskCounty] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const saved = localStorage.getItem('efarmerke_county') || ''
    setCounty(saved)
  }, [])

  // Quantity controls
  const stockCap = Number.isFinite(product.quantity) ? product.quantity : Infinity
  const limit    = Math.max(1, stockCap)

  const [reservedUntil, setReservedUntil] = useState(product.reservedUntil)
  const [quantity, setQuantity] = useState(MIN_GOATS)

  const isReserved =
    !!reservedUntil && new Date(reservedUntil).getTime() > Date.now()

  // Fee math (flat per goat, one hub)
  const transportFee = quantity * TRANSPORT_PER_GOAT
  const itemsTotal   = quantity * product.price
  const orderTotal   = itemsTotal + transportFee

  function persistCounty(val) {
    if (typeof window === 'undefined') return
    localStorage.setItem('efarmerke_county', val)
    setCounty(val)
  }

  async function addToCartCore() {
    // update local cart
    const raw  = localStorage.getItem(CART_KEY) || '[]'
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
      transportFee,
      transportMeta: { hub: HUB_NAME, perGoat: TRANSPORT_PER_GOAT, county },
      // keep source so checkout knows it’s an auction item if needed
      source: product.source || 'catalog',
    }

    if (idx > -1) cart[idx] = item
    else cart.push(item)
    localStorage.setItem(CART_KEY, JSON.stringify(cart))

    // reserve on server for 5 minutes
    try {
      const res = await fetch('/api/products/reserve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: product._id, expiresIn: 300 }),
      })
      if (res.ok) {
        const { reservedUntil: iso } = await res.json()
        setReservedUntil(iso)
      }
    } catch (err) {
      console.error('reserve failed', err)
    }

    alert(
      `Added ${quantity} goat(s) to cart.\n` +
      `County: ${county || '—'} • Hub: ${HUB_NAME}\n` +
      `Transport: KSh ${transportFee.toLocaleString()}`
    )
  }

  async function addToCart() {
    if (typeof window === 'undefined') return

    if (!user) {
      const next = encodeURIComponent(`/products/${product._id}`)
      return router.push(`/signin?next=${next}`)
    }

    if (quantity < MIN_GOATS) {
      return alert(`Minimum order is ${MIN_GOATS} goat${MIN_GOATS > 1 ? 's' : ''}.`)
    }
    if (quantity > limit) {
      return alert(`You can add at most ${limit} goat(s) (based on available stock).`)
    }

    // Auctions require county selection
    if (isAuction && !county) {
      setAskCounty(true)
      return
    }

    await addToCartCore()
  }

  function confirmCountyAndAdd() {
    if (!county) return
    persistCounty(county)
    setAskCounty(false)
    addToCartCore()
  }

  return (
    <>
      <Head>
        <title>{product.name} • EfarmerKE</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="container py-4">
        <Link href={isAuction ? '/auctions' : '/products'} legacyBehavior>
          <a className="btn btn-outline-primary mb-3">← Back to Listings</a>
        </Link>

        {/* Auction-only banner */}
        {isAuction && (
          <div className="alert alert-info d-flex justify-content-between align-items-start">
            <div>
              <div className="fw-bold">Auction Delivery via {HUB_NAME}</div>
              Transport: <strong>KSh {TRANSPORT_PER_GOAT.toLocaleString()}</strong> per goat. Minimum: <strong>{MIN_GOATS}</strong>.
              {county ? (
                <div className="mt-1">
                  County: <strong>{county}</strong>{' '}
                  <button type="button" className="btn btn-link p-0 ms-2" onClick={() => setAskCounty(true)}>
                    Change
                  </button>
                </div>
              ) : (
                <div className="mt-1">
                  <em>Select your county when adding to cart.</em>
                </div>
              )}
            </div>
          </div>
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
            <p className="h4 text-success mb-2">
              KSH {product.price.toLocaleString()}
            </p>
            <small className="text-muted mb-4">
              In stock: <strong>{Number.isFinite(product.quantity) ? product.quantity : '—'}</strong>
            </small>

            <p className="flex-grow-1">{product.description}</p>

            <div className="d-flex align-items-center mb-2">
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={quantity <= MIN_GOATS}
                onClick={() => setQuantity(q => Math.max(MIN_GOATS, q - 1))}
                title={`Minimum ${MIN_GOATS}`}
              >
                –
              </button>
              <span className="mx-3">{quantity}</span>
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={quantity >= limit}
                onClick={() => setQuantity(q => Math.min(limit, q + 1))}
                title={`Max ${limit} (stock)`}
              >
                +
              </button>
            </div>

            <small className="text-muted mb-3 d-block">
              Transport from {HUB_NAME}: KSh {TRANSPORT_PER_GOAT.toLocaleString()} × {quantity} ={' '}
              <strong>KSh {transportFee.toLocaleString()}</strong>
            </small>

            {/* Order summary */}
            <div className="card mb-3">
              <div className="card-body">
                <div className="d-flex justify-content-between">
                  <span>Items ({quantity} × KSh {product.price.toLocaleString()})</span>
                  <strong>KSh {itemsTotal.toLocaleString()}</strong>
                </div>
                <div className="d-flex justify-content-between">
                  <span>Transport</span>
                  <strong>KSh {transportFee.toLocaleString()}</strong>
                </div>
                <hr className="my-2" />
                <div className="d-flex justify-content-between">
                  <span>Total</span>
                  <strong>KSh {orderTotal.toLocaleString()}</strong>
                </div>
              </div>
            </div>

            <button
              onClick={addToCart}
              disabled={isReserved || limit < MIN_GOATS}
              className="btn btn-success btn-lg mt-1"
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

      {/* County prompt (simple modal) */}
      {askCounty && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1050
          }}
        >
          <div className="card shadow" style={{ width: 460, maxWidth: '95%' }}>
            <div className="card-body">
              <h5 className="card-title mb-3">Select your County</h5>
              <p className="text-muted">We use this to plan transport from {HUB_NAME}.</p>
              <select
                className="form-select mb-3"
                value={county}
                onChange={(e) => setCounty(e.target.value)}
              >
                <option value="">-- Choose County --</option>
                {COUNTIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <div className="d-flex gap-2">
                <button
                    className="btn btn-primary"
                    disabled={!county}
                    onClick={confirmCountyAndAdd}
                >
                  Continue
                </button>
                <button className="btn btn-outline-secondary" onClick={() => setAskCounty(false)}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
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

  // ensure we always pass a source for logic above
  if (!product.source) product.source = 'catalog'

  return { props: { product } }
}
