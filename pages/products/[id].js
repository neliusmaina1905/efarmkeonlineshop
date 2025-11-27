// pages/products/[id].js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useContext, useEffect } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../../context/AuthContext'
import getNearestHub from '../../lib/getNearestHub'

// One hub
const HUB_NAME = 'Baringo Hub'

// Counties for the selector (you can expand this list)
const COUNTIES = [
  'Samburu','Marsabit','Turkana','Isiolo','Garissa','Wajir','Mandera',
  'Baringo','West Pokot','Elgeyo Marakwet','Laikipia','Nakuru','Trans-Nzoia','Uasin Gishu',
  'Nandi','Kericho','Bomet','Kisumu','Siaya','Homa Bay','Kisii','Nyamira','Migori',
  'Nairobi','Machakos','Kiambu','Murang’a','Kajiado','Makueni','Tharaka Nithi','Nyandarua',
  'Embu','Meru','Kirinyaga','Kitui','Taita Taveta','Nyeri','Tana River','Kwale','Kilifi','Lamu'
]

// LocalStorage keys (align with cart)
const CART_KEY   = 'efarmerke_cart'
const COUNTY_KEY = 'efarmerke_auction_county'

// --- keep your constants as-is ---
const PER_GOAT_FEE   = 300
const FLAT_1_TO_3    = 7500 // (unused now, kept as requested)
const FLAT_4PLUS     = 40000
const LORRY_CAPACITY = 100

export default function ProductDetail({ product }) {
  if (!product) return null

  const { user } = useContext(AuthContext)
  const router   = useRouter()

  // Treat missing source as 'catalog'
  const isAuction = (product.source || 'catalog') === 'auction'

  // County selection (auctions only)
  const [county, setCounty]       = useState('')
  const [askCounty, setAskCounty] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    // restore last chosen auction county
    const saved = localStorage.getItem(COUNTY_KEY) || ''
    setCounty(saved)
  }, [])

  // Stock limits
  const stockCap = Number.isFinite(product.quantity) ? product.quantity : Infinity
  const limit    = Math.max(1, stockCap)

  const [reservedUntil, setReservedUntil] = useState(product.reservedUntil)

  // Lookup logistics for the selected county (auctions)
  // Fallback when no county selected: hops=Infinity, min=1, cost=0 (will force county modal)
  const info = isAuction && county ? getNearestHub(county) : { hops: Infinity, minGoats: 1, cost: 0 }
  const activeHops    = isAuction ? info.hops : 0

  // NEW: minimums by hops
  // 0 hops  -> min 1
  // 1–3 hops -> min 25
  // 4+ hops -> use county minGoats (existing behavior)
  const baseMinForCounty = isAuction ? (Number.isFinite(info.minGoats) ? info.minGoats : 1) : 1
  const minForCounty =
    isAuction && Number.isFinite(activeHops)
      ? (activeHops === 0
          ? 1
          : activeHops <= 3
            ? 25
            : baseMinForCounty)
      : 1

  const [quantity, setQuantity] = useState(minForCounty)
  useEffect(() => {
    setQuantity(q => Math.max(minForCounty, Math.min(q, limit)))
  }, [minForCounty, limit])

  const isReserved =
    !!reservedUntil && new Date(reservedUntil).getTime() > Date.now()

  // --- Transport math (auction only) ---
  // 0 hops        -> KSh 300 per goat (min 1)
  // 1–3 hops      -> KSh 300 per goat (min 25)
  // 4+ hops       -> ceil(quantity / 100) * KSh 40,000 (min from county)
  const lorries = isAuction && activeHops >= 4
    ? Math.ceil(quantity / LORRY_CAPACITY)
    : 0

  const perGoatBand = isAuction && Number.isFinite(activeHops) && (activeHops === 0 || activeHops <= 3)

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

  // NEW: inline county change from banner
  function handleCountyInline(e) {
    const val = e.target.value
    persistCounty(val)
    // quantity will auto-adjust via the useEffect that watches minForCounty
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
      // save transport details so cart shows the SAME math
      transportFee,
      transportMeta: {
        hub: HUB_NAME,
        hops: activeHops,
        county,
        minRequired: minForCounty,
        // For transparency (not strictly needed by cart):
        baseCost: info.cost || 0,
        // 4+ hops clarity
        lorries,
        perLorry: FLAT_4PLUS,
      },
      // top-level fields the cart reads:
      source:       product.source || 'catalog',
      auctionHops:  activeHops,
      auctionCounty: county,
    }

    if (idx > -1) cart[idx] = item
    else cart.push(item)
    localStorage.setItem(CART_KEY, JSON.stringify(cart))

    // reserve on server for 5 minutes (best-effort)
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
      !Number.isFinite(activeHops)
        ? `Select county to see transport.`
        : activeHops === 0
          ? `0 hops: KSh ${PER_GOAT_FEE.toLocaleString()} × ${quantity} = KSh ${(quantity * PER_GOAT_FEE).toLocaleString()} • Min ${minForCounty}`
          : activeHops <= 3
            ? `1–3 hops: KSh ${PER_GOAT_FEE.toLocaleString()} × ${quantity} = KSh ${(quantity * PER_GOAT_FEE).toLocaleString()} • Min ${minForCounty}`
            : `4+ hops: KSh ${FLAT_4PLUS.toLocaleString()} per 100 goats (ceil) • Lorries ${lorries} • Fee KSh ${(lorries * FLAT_4PLUS).toLocaleString()} • Min ${minForCounty}`

    alert(
      `Added ${quantity} goat(s) to cart.\n` +
      `County: ${county || '—'} • Hub: ${HUB_NAME} • Hops: ${Number.isFinite(activeHops) ? activeHops : '—'}\n` +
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
      return alert(`Minimum order is ${minForCounty} goat${minForCounty > 1 ? 's' : ''} for ${county}.`)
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

        {/* Auction-only banner with inline county selector */}
        {isAuction && (
          <div className="alert alert-info">
            <div className="fw-bold">Auction Delivery via {HUB_NAME}</div>

            {county && Number.isFinite(activeHops) ? (
              <>
                {activeHops === 0 && (
                  <div>
                    <strong>0 hops</strong>: Transport{' '}
                    <strong>KSh {PER_GOAT_FEE.toLocaleString()}</strong> per goat,
                    minimum <strong>1</strong>.
                  </div>
                )}
                {activeHops >= 1 && activeHops <= 3 && (
                  <div>
                    <strong>{activeHops} hop{activeHops > 1 ? 's' : ''}</strong>:{' '}
                    Transport <strong>KSh {PER_GOAT_FEE.toLocaleString()}</strong>{' '}
                    per goat, minimum <strong>25</strong> goats.
                  </div>
                )}
                {activeHops >= 4 && (
                  <div>
                    <strong>{activeHops} hops</strong>: Transport{' '}
                    <strong>KSh {FLAT_4PLUS.toLocaleString()}</strong> per 100 goats (<em>ceil</em>),
                    minimum <strong>{minForCounty}</strong> goats.<br />
                    Lorries needed: <strong>{lorries}</strong> • Fee:{' '}
                    <strong>KSh {(lorries * FLAT_4PLUS).toLocaleString()}</strong>
                  </div>
                )}
              </>
            ) : (
              <div className="mt-1">
                <em>Choose your county to see transport rules and minimum order.</em>
              </div>
            )}

            <div className="mt-2">
              <label className="form-label mb-1 small">County of delivery</label>
              <div className="d-flex flex-wrap align-items-center gap-2">
                <select
                  className="form-select form-select-sm"
                  value={county}
                  onChange={handleCountyInline}
                >
                  <option value="">-- Choose County --</option>
                  {COUNTIES.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                {county && Number.isFinite(activeHops) && (
                  <span className="small text-muted">
                    Hops: {activeHops} • Min {minForCounty} goat
                    {minForCounty > 1 ? 's' : ''} • Transport:{' '}
                    {perGoatBand
                      ? `KSh ${PER_GOAT_FEE.toLocaleString()} per goat`
                      : `KSh ${FLAT_4PLUS.toLocaleString()} per 100 goats (ceil)`}
                  </span>
                )}
              </div>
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

            {/* Updated rule text below +/- */}
            <small className="text-muted mb-3 d-block">
              {isAuction ? (
                Number.isFinite(activeHops) ? (
                  activeHops === 0 ? (
                    <>
                      0 hops: Transport <strong>KSh {PER_GOAT_FEE.toLocaleString()}</strong> × {quantity} =
                      <strong> KSh {(quantity * PER_GOAT_FEE).toLocaleString()}</strong> • Min <strong>{minForCounty}</strong>
                    </>
                  ) : activeHops <= 3 ? (
                    <>
                      1–3 hops: Transport <strong>KSh {PER_GOAT_FEE.toLocaleString()}</strong> × {quantity} =
                      <strong> KSh {(quantity * PER_GOAT_FEE).toLocaleString()}</strong> • Min <strong>{minForCounty}</strong>
                    </>
                  ) : (
                    <>
                      4+ hops: Transport <strong>KSh {FLAT_4PLUS.toLocaleString()}</strong> per 100 goats (<em>ceil</em>) • Min <strong>{minForCounty}</strong><br/>
                      Lorries needed: <strong>{lorries}</strong> •
                      Fee: <strong>KSh {(lorries * FLAT_4PLUS).toLocaleString()}</strong>
                    </>
                  )
                ) : (
                  <>Select your county to see transport.</>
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
                {isAuction && Number.isFinite(activeHops) && (
                  <div className="d-flex justify-content-between">
                    <span>
                      Transport {perGoatBand ? '(per-goat)' : '(per 100 goats • ceil)'}
                    </span>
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
                We use your county to determine the cost of transportation.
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
              {county && (() => {
                const preview = getNearestHub(county)
                const h = preview.hops
                const baseMin = Number.isFinite(preview.minGoats) ? preview.minGoats : 1
                const minText = Number.isFinite(h) ? (h === 0 ? 1 : h <= 3 ? 25 : baseMin) : 1
                return (
                  <div className="mt-3 small text-muted">
                    Hops for <strong>{county}</strong>: <strong>{preview.hops}</strong> —{' '}
                    {preview.hops === 0
                      ? `KSh ${PER_GOAT_FEE.toLocaleString()} per goat, min ${minText}.`
                      : preview.hops <= 3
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

export async function getServerSideProps({ params, req }) {
  const protocol = req.headers['x-forwarded-proto'] || 'http'
  const host     = req.headers['host']
  const baseUrl  = `${protocol}://${host}`

  const res = await fetch(`${baseUrl}/api/products/${params.id}`)

