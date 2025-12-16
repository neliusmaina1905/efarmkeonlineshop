// pages/products/[id].js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useContext, useEffect } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../../context/AuthContext'
import getNearestHub from '../../lib/getNearestHub'

// One hub
const HUB_NAME = 'Baringo Hub'

// Counties for the selector
const COUNTIES = [
  'Samburu', 'Marsabit', 'Turkana', 'Isiolo', 'Garissa', 'Wajir', 'Mandera',
  'Baringo', 'West Pokot', 'Elgeyo Marakwet', 'Laikipia', 'Nakuru', 'Trans-Nzoia', 'Uasin Gishu',
  'Nandi', 'Kericho', 'Bomet', 'Kisumu', 'Siaya', 'Homa Bay', 'Kisii', 'Nyamira', 'Migori',
  'Nairobi', 'Machakos', 'Kiambu', "Murang'a", 'Kajiado', 'Makueni', 'Tharaka Nithi', 'Nyandarua',
  'Embu', 'Meru', 'Kirinyaga', 'Kitui', 'Taita Taveta', 'Nyeri', 'Tana River', 'Kwale', 'Kilifi', 'Lamu',
]

// LocalStorage keys (align with cart / checkout)
const CART_KEY = 'efarmerke_cart'
const COUNTY_KEY = 'efarmerke_auction_county'

// Transport / capacity constants
const PER_GOAT_FEE = 300
const FLAT_4PLUS = 40000
const LORRY_CAPACITY = 100

export default function ProductDetail({ product }) {
  if (!product) return null

  const { user } = useContext(AuthContext)
  const router = useRouter()

  // Normalise product fields from API/SSR
  const source = product.source || 'catalog'
  const isAuction = source === 'auction'

  // ✅ reserve eligibility
  const reserveEnabled = !!product.reserveEnabled
  const shouldReserveOnAdd = isAuction && reserveEnabled

  const numericQty = Number.isFinite(Number(product.quantity))
    ? Number(product.quantity)
    : 0
  const stockCap = numericQty > 0 ? numericQty : 0
  const limit = Math.max(0, stockCap)

  const [reservedUntil, setReservedUntil] = useState(product.reservedUntil || null)

  // County selection (auctions only)
  const [county, setCounty] = useState('')
  const [askCounty, setAskCounty] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const saved = localStorage.getItem(COUNTY_KEY) || ''
    setCounty(saved)
  }, [])

  // Lookup logistics for the selected county (auctions)
  const info = isAuction && county
    ? getNearestHub(county)
    : { hops: Infinity, minGoats: 1, cost: 0 }

  const activeHops = isAuction ? info.hops : 0

  // Minimum order logic
  const baseMinForCounty = isAuction
    ? (Number.isFinite(info.minGoats) ? info.minGoats : 1)
    : 1

  const minForCounty =
    isAuction && Number.isFinite(activeHops)
      ? (activeHops === 0
          ? 1
          : activeHops <= 3
            ? 25
            : baseMinForCounty)
      : 1

  const [quantity, setQuantity] = useState(minForCounty)

  // Keep quantity inside [minForCounty, limit]
  useEffect(() => {
    setQuantity(q =>
      Math.max(
        minForCounty,
        limit > 0 ? Math.min(q, limit) : minForCounty,
      ),
    )
  }, [minForCounty, limit])

  const isReserved =
    !!reservedUntil && new Date(reservedUntil).getTime() > Date.now()

  // --- Transport math (auction only) ---
  const lorries = isAuction && activeHops >= 4
    ? Math.ceil(quantity / LORRY_CAPACITY)
    : 0

  const perGoatBand =
    isAuction &&
    Number.isFinite(activeHops) &&
    (activeHops === 0 || activeHops <= 3)

  const transportFee = isAuction
    ? (perGoatBand
        ? quantity * PER_GOAT_FEE
        : lorries * FLAT_4PLUS)
    : 0

  const itemsTotal = quantity * product.price
  const orderTotal = itemsTotal + transportFee

  function persistCounty(val) {
    if (typeof window === 'undefined') return
    localStorage.setItem(COUNTY_KEY, val)
    setCounty(val)
  }

  async function addToCartCore() {
    if (typeof window === 'undefined') return

    // ✅ 1) Reserve FIRST (auction + reserveEnabled only)
    if (shouldReserveOnAdd) {
      try {
        const res = await fetch('/api/products/reserve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productId: product._id,
            expiresInSeconds: 15 * 60, // 15 minutes
          }),
        })

        const data = await res.json().catch(() => ({}))

        if (!res.ok) {
          if (res.status === 409) {
            alert('This goat is already reserved by someone else. Please refresh.')
            return
          }
          alert(data.error || 'Failed to reserve this goat. Please try again.')
          return
        }

        if (data.reservedUntil) setReservedUntil(data.reservedUntil)
      } catch (err) {
        console.error('reserve failed', err)
        alert('Network error while reserving. Please try again.')
        return
      }
    }

    // ✅ 2) Only after successful reserve (or if not reservable), write to cart
    const raw = localStorage.getItem(CART_KEY) || '[]'
    const cart = JSON.parse(raw)
    const idx = cart.findIndex(i => i.id === product._id)

    const item = {
      id: product._id,
      name: product.name,
      gender: product.gender || '',
      ageRange: product.ageRange || '',
      price: product.price,
      image: product.images?.[0] || '',
      quantity: Number(quantity) || 0,
      transportFee,
      transportMeta: {
        hub: HUB_NAME,
        hops: activeHops,
        county,
        minRequired: minForCounty,
        baseCost: info.cost || 0,
        lorries,
        perLorry: FLAT_4PLUS,
      },
      source,
      // ✅ store reserve eligibility to prevent guessing later
      reserveEnabled: shouldReserveOnAdd,
      auctionId: product.auction || null,
      auctionHops: activeHops,
      auctionCounty: county,
    }

    if (idx > -1) cart[idx] = item
    else cart.push(item)

    localStorage.setItem(CART_KEY, JSON.stringify(cart))

    alert(
      `Added ${quantity} goat(s) to cart.\n` +
        `County: ${county || '—'} • Hub: ${HUB_NAME} • Hops: ${
          Number.isFinite(activeHops) ? activeHops : '—'
        }\n` +
        `Transport: KSh ${transportFee.toLocaleString()}`,
    )
  }

  async function addToCart() {
    if (typeof window === 'undefined') return

    if (!user) {
      const next = encodeURIComponent(`/products/${product._id}`)
      return router.push(`/signin?next=${next}`)
    }

    if (isAuction && !county) {
      setAskCounty(true)
      return
    }

    if (quantity < minForCounty) {
      return alert(
        `Minimum order is ${minForCounty} goat${minForCounty > 1 ? 's' : ''} for ${county}.`,
      )
    }
    if (limit > 0 && quantity > limit) {
      return alert(`You can add at most ${limit} goat(s) (based on available stock).`)
    }
    if (limit === 0) {
      return alert('This product is out of stock.')
    }

    await addToCartCore()
  }

  function confirmCountyAndAdd() {
    if (!county) return
    persistCounty(county)
    setAskCounty(false)

    const newInfo = getNearestHub(county)
    const hops = newInfo.hops
    const baseMin = Number.isFinite(newInfo.minGoats) ? newInfo.minGoats : 1
    const newMin =
      Number.isFinite(hops)
        ? (hops === 0 ? 1 : hops <= 3 ? 25 : baseMin)
        : 1

    setQuantity(q => Math.max(newMin, q))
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

        {isAuction && (
          <div className="alert alert-info d-flex justify-content-between align-items-center">
            <div>
              <div className="fw-bold">Auction Delivery via {HUB_NAME}</div>
              <div className="mt-1">
                Select your county of delivery to determine the cost of transportation.
                {county && (
                  <>
                    {' '}Current county: <strong>{county}</strong>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline-primary btn-sm"
              onClick={() => setAskCounty(true)}
            >
              {county ? 'Change county' : 'Select county'}
            </button>
          </div>
        )}

        <div className="row g-4">
          <div className="col-md-6">
            <div id="prodCarousel" className="carousel slide" data-bs-ride="carousel">
              <div className="carousel-inner">
                {(product.images || []).map((src, i) => (
                  <div key={i} className={`carousel-item ${i === 0 ? 'active' : ''}`}>
                    <img
                      src={src}
                      className="d-block w-100 rounded"
                      style={{ maxHeight: '400px', objectFit: 'cover' }}
                      alt={`${product.name} ${i + 1}`}
                      loading={i === 0 ? 'eager' : 'lazy'}
                      fetchPriority={i === 0 ? 'high' : 'auto'}
                      decoding="async"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none'
                      }}
                    />
                  </div>
                ))}
              </div>

              {product.images && product.images.length > 1 && (
                <>
                  <button
                    className="carousel-control-prev"
                    type="button"
                    data-bs-target="#prodCarousel"
                    data-bs-slide="prev"
                  >
                    <span className="carousel-control-prev-icon" />
                  </button>
                  <button
                    className="carousel-control-next"
                    type="button"
                    data-bs-target="#prodCarousel"
                    data-bs-slide="next"
                  >
                    <span className="carousel-control-next-icon" />
                  </button>
                </>
              )}
            </div>

            {/* ✅ do not preload video */}
            {product.video && (
              <video
                controls
                preload="none"
                className="w-100 rounded mt-3"
                style={{ maxHeight: '300px' }}
              >
                <source src={product.video} type="video/mp4" />
                Your browser does not support the video tag.
              </video>
            )}
          </div>

          <div className="col-md-6 d-flex flex-column">
            <h1 className="mb-3">{product.name}</h1>
            <p className="h4 text-success mb-2">KSH {product.price.toLocaleString()}</p>
            <small className="text-muted mb-4">
              In stock: <strong>{limit > 0 ? limit : 0}</strong>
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
                –{/* keep as you had */}
              </button>
              <span className="mx-3">{quantity}</span>
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={limit === 0 || quantity >= limit}
                onClick={() => setQuantity(q => Math.min(limit || minForCounty, q + 1))}
                title={limit > 0 ? `Max ${limit} (stock)` : 'Out of stock'}
              >
                +
              </button>
            </div>

            <small className="text-muted mb-3 d-block">
              {isAuction ? (
                Number.isFinite(activeHops) ? (
                  activeHops <= 3 ? (
                    <>
                      0–3 hops: Transport <strong>KSh {PER_GOAT_FEE.toLocaleString()}</strong> × {quantity} =
                      <strong> KSh {(quantity * PER_GOAT_FEE).toLocaleString()}</strong> • Min <strong>{minForCounty}</strong>
                    </>
                  ) : (
                    <>
                      4+ hops: Transport <strong>KSh {FLAT_4PLUS.toLocaleString()}</strong> per 100 goats (ceil) • Min <strong>{minForCounty}</strong>
                      <br />
                      Lorries needed: <strong>{lorries}</strong> • Fee:{' '}
                      <strong>KSh {(lorries * FLAT_4PLUS).toLocaleString()}</strong>
                    </>
                  )
                ) : (
                  <>Select your county to see transport.</>
                )
              ) : (
                <>Transport not required for regular market listing.</>
              )}
            </small>

            <div className="card mb-3">
              <div className="card-body">
                <div className="d-flex justify-content-between">
                  <span>Items ({quantity} × KSh {product.price.toLocaleString()})</span>
                  <strong>KSh {itemsTotal.toLocaleString()}</strong>
                </div>
                {isAuction && Number.isFinite(activeHops) && (
                  <div className="d-flex justify-content-between">
                    <span>Transport {perGoatBand ? '(per-goat)' : '(per 100 goats • ceil)'}</span>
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
              disabled={isReserved || limit === 0 || limit < minForCounty}
              className="btn btn-success btn-lg mt-1"
            >
              {isReserved ? 'Reserved' : limit === 0 ? 'Out of stock' : `Add ${quantity} to Cart`}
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
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1050,
          }}
        >
          <div className="card shadow" style={{ width: 460, maxWidth: '95%' }}>
            <div className="card-body">
              <h5 className="card-title mb-3">Select your County</h5>
              <p className="text-muted">We use your county to determine the cost of transportation.</p>

              <select
                className="form-select mb-3"
                value={county}
                onChange={e => setCounty(e.target.value)}
              >
                <option value="">-- Choose County --</option>
                {COUNTIES.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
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

              {county && (() => {
                const preview = getNearestHub(county)
                const h = preview.hops
                const baseMin = Number.isFinite(preview.minGoats) ? preview.minGoats : 1
                const minText = Number.isFinite(h) ? (h <= 3 ? 25 : baseMin) : 1

                return (
                  <div className="mt-3 small text-muted">
                    Hops for <strong>{county}</strong>: <strong>{preview.hops}</strong> —{' '}
                    {Number.isFinite(h) && h <= 3
                      ? `KSh ${PER_GOAT_FEE.toLocaleString()} per goat, min ${minText}.`
                      : `KSh ${FLAT_4PLUS.toLocaleString()} per 100 goats (ceil), min ${minText}.`}
                  </div>
                )
              })()}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// ✅ SSG + ISR (replaces getServerSideProps)
export async function getStaticPaths() {
  return { paths: [], fallback: 'blocking' } // don’t build all IDs at deploy
}

export async function getStaticProps({ params }) {
  const dbConnect = (await import('../../lib/mongodb')).default
  const Product = (await import('../../models/Product')).default
  const mongoose = (await import('mongoose')).default

  await dbConnect()

  if (!mongoose.Types.ObjectId.isValid(params.id)) {
    return { notFound: true, revalidate: 30 }
  }

  const doc = await Product.findById(params.id).lean()
  if (!doc) return { notFound: true, revalidate: 30 }

  const product = {
    _id: doc._id.toString(),
    name: doc.name || doc.title || 'Goat lot',
    description: doc.description || '',
    price: Number(doc.price || 0),
    quantity: Number.isFinite(Number(doc.quantity)) ? Number(doc.quantity) : 0,
    images: Array.isArray(doc.images) ? doc.images : [],
    video: doc.video || null,
    gender: doc.gender || '',
    ageRange: doc.ageRange || '',
    source: doc.source || 'catalog',
    // ✅ include reserve flags so UI can enforce correct behavior
    reserveEnabled: !!doc.reserveEnabled,
    auction: doc.auction ? doc.auction.toString() : null,
    reservedUntil: doc.reservedUntil ? new Date(doc.reservedUntil).toISOString() : null,
  }

  return {
    props: { product },
    revalidate: 30, // adjust (30–120s is typical)
  }
}
