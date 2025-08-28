// pages/products/[id].js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useContext, useEffect } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../../context/AuthContext'

// ---------------- Delivery settings (single hub) ----------------
const HUB_NAME = 'Baringo Hub'

// Per-goat pricing for near deliveries (<= 1 hop)
const PER_GOAT_FEE = 300

// Flat pricing + higher minimum when hops > 1
const FLAT_FEE_GT1 = 40000
const MIN_GT1      = 25

// Counties list for the selector (extend as needed)
const COUNTIES = [
  'Baringo','Nakuru','Laikipia','Elgeyo Marakwet','Uasin Gishu','Kericho','Bomet','Samburu','Narok',
  'Nairobi','Kiambu','Kajiado','Turkana','West Pokot','Bungoma','Trans Nzoia','Embu','Kirinyaga','Nyeri',
  'Murang’a','Nyandarua','Kisumu','Siaya','Homa Bay','Migori','Kisii','Nyamira','Mombasa','Kwale','Kilifi',
  'Tana River','Lamu','Taita Taveta'
]

// How far each county is from the Baringo hub (in hops).
// 0 or 1 => per-goat pricing/min=1; >1 => flat fee/min=25
// Any county not listed here defaults to 2 (strict rule).
const COUNTY_HOPS = {
  Baringo: 0,
  Nakuru: 1,
  Laikipia: 1,
  'Elgeyo Marakwet': 1,
  'Uasin Gishu': 1,
  Kericho: 1,
  Bomet: 1,
  Samburu: 1,
  // everything else => treated as 2+ hops
}

function hopsFor(county) {
  if (!county) return 2
  return Number.isInteger(COUNTY_HOPS[county]) ? COUNTY_HOPS[county] : 2
}

export default function ProductDetail({ product }) {
  if (!product) return null

  const { user } = useContext(AuthContext)
  const router   = useRouter()
  const CART_KEY = 'efarmerke_cart'

  // Treat missing source as 'catalog'
  const isAuction = (product.source || 'catalog') === 'auction'

  // Stored county (auctions only)
  const [county, setCounty]       = useState('')
  const [askCounty, setAskCounty] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const saved = localStorage.getItem('efarmerke_county') || ''
    setCounty(saved)
  }, [])

  // Stock (cap)
  const stockCap = Number.isFinite(product.quantity) ? product.quantity : Infinity
  const limit    = Math.max(1, stockCap)

  const [reservedUntil, setReservedUntil] = useState(product.reservedUntil)

  // Minimum depends on hops if auction
  const activeHops = isAuction ? hopsFor(county) : 0
  const minForCounty = isAuction ? (activeHops > 1 ? MIN_GT1 : 1) : 1

  const [quantity, setQuantity] = useState(minForCounty)

  // Keep quantity within min whenever county/hops change
  useEffect(() => {
    setQuantity(q => Math.max(minForCounty, Math.min(q, limit)))
  }, [minForCounty, limit])

  const isReserved =
    !!reservedUntil && new Date(reservedUntil).getTime() > Date.now()

  // Transport math
  const transportFee =
    isAuction
      ? (activeHops > 1 ? FLAT_FEE_GT1 : quantity * PER_GOAT_FEE)
      : 0

  const itemsTotal = quantity * product.price
  const orderTotal = itemsTotal + transportFee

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
      transportMeta: {
        hub: HUB_NAME,
        perGoat: activeHops > 1 ? 0 : PER_GOAT_FEE,
        flatFee: activeHops > 1 ? FLAT_FEE_GT1 : 0,
        hops: activeHops,
        county,
        minRequired: minForCounty,
      },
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

    const ruleText =
      activeHops > 1
        ? `Flat transport KSh ${FLAT_FEE_GT1.toLocaleString()} • Min ${MIN_GT1}`
        : `Transport KSh ${PER_GOAT_FEE.toLocaleString()} per goat • Min 1`

    alert(
      `Added ${quantity} goat(s) to cart.\n` +
      `County: ${county || '—'} • Hub: ${HUB_NAME} • Hops: ${activeHops}\n` +
      `${ruleText}\n` +
      `Transport: KSh ${transportFee.toLocaleString()}`
    )
  }

  async function addToCart() {
    if (typeof window === 'undefined') return

    if (!user) {
      const next = encodeURIComponent(`/products/${product._id}`)
      return router.push(`/signin?next=${next}`)
    }

    // Auctions require county to compute min/fees
    if (isAuction && !county) {
      setAskCounty(true)
      return
    }

    // Enforce min/max
    if (quantity < minForCounty) {
      return alert(`Minimum order is ${minForCounty} goat${minForCounty > 1 ? 's' : ''} for your county.`)
    }
    if (quantity > limit) {
      return alert(`You can add at most ${limit} goat(s) (based on available stock).`)
    }

    await addToCartCore()
  }

  function confirmCountyAndAdd() {
    if (!county) return
    persistCounty(county)
    setAskCounty(false)
    // Quantity may be below new min; bump it now
    const newMin = hopsFor(county) > 1 ? MIN_GT1 : 1
    setQuantity(q => Math.max(newMin, q))
    // Proceed after a tick to let state settle
    setTimeout(() => addToCartCore(), 0)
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

        {/* Auction-only banner with hops rule */}
        {isAuction && (
          <div className="alert alert-info d-flex justify-content-between align-items-start">
            <div>
              <div className="fw-bold">Auction Delivery via {HUB_NAME}</div>
              {activeHops > 1 ? (
                <>
                  <div>
                    <strong>Beyond 1 hop</strong>: Flat transport{' '}
                    <strong>KSh {FLAT_FEE_GT1.toLocaleString()}</strong>, minimum{' '}
                    <strong>{MIN_GT1}</strong> goats.
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <strong>Within 1 hop</strong>: Transport{' '}
                    <strong>KSh {PER_GOAT_FEE.toLocaleString()}</strong> per goat, minimum{' '}
                    <strong>1</strong>.
                  </div>
                </>
              )}
              {county ? (
                <div className="mt-1">
                  County: <strong>{county}</strong> (hops: {activeHops}){' '}
                  <button type="button" className="btn btn-link p-0 ms-2" onClick={() => setAskCounty(true)}>
                    Change
                  </button>
                </div>
              ) : (
                <div className="mt-1">
                  <em>Select your county when adding to cart to apply the correct rule.</em>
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
                disabled={quantity <= minForCounty}
                onClick={() => setQuantity(q => Math.max(minForCounty, q - 1))}
                title={`Minimum ${minForCounty}`}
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
              {isAuction ? (
                activeHops > 1 ? (
                  <>
                    Beyond 1 hop: Flat transport{' '}
                    <strong>KSh {FLAT_FEE_GT1.toLocaleString()}</strong> • Min{' '}
                    <strong>{MIN_GT1}</strong>
                  </>
                ) : (
                  <>
                    Within 1 hop: Transport{' '}
                    <strong>KSh {PER_GOAT_FEE.toLocaleString()}</strong> × {quantity} ={' '}
                    <strong>KSh {(quantity * PER_GOAT_FEE).toLocaleString()}</strong> • Min{' '}
                    <strong>1</strong>
                  </>
                )
              ) : (
                <>Transport not required for regular market listing.</>
              )}
            </small>

            {/* Order summary */}
            <div className="card mb-3">
              <div className="card-body">
                <div className="d-flex justify-content-between">
                  <span>Items ({quantity} × KSh {product.price.toLocaleString()})</span>
                  <strong>KSh {itemsTotal.toLocaleString()}</strong>
                </div>
                {isAuction && (
                  <div className="d-flex justify-content-between">
                    <span>Transport ({activeHops > 1 ? 'flat' : 'per-goat'})</span>
                    <strong>KSh {transportFee.toLocaleString()}</strong>
                  </div>
                )}
                <hr className="my-2" />
                <div className="d-flex justify-content-between">
                  <span>Total</span>
                  <strong>KSh {orderTotal.toLocaleString()}</strong>
                </div>
              </div>
            </div>

            <button
              onClick={addToCart}
              disabled={isReserved || limit < minForCounty}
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

      {/* County prompt (modal) */}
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
              <p className="text-muted">
                We use your county to apply the correct hops rule from <strong>{HUB_NAME}</strong>.
              </p>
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
              {county && (
                <div className="mt-3 small text-muted">
                  Hops for <strong>{county}</strong>: <strong>{hopsFor(county)}</strong> —{' '}
                  {hopsFor(county) > 1
                    ? `Flat transport KSh ${FLAT_FEE_GT1.toLocaleString()}, min ${MIN_GT1}.`
                    : `KSh ${PER_GOAT_FEE.toLocaleString()} per goat, min 1.`}
                </div>
              )}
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

  if (!product.source) product.source = 'catalog'
  return { props: { product } }
}
