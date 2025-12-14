// pages/products.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useContext, useMemo } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../context/AuthContext'
import getNearestHub from '../lib/getNearestHub'
import dbConnect from '../lib/mongodb'
import Product from '../models/Product'

// List of all counties supported
const COUNTIES = [
  'Samburu', 'Marsabit', 'Turkana', 'Isiolo', 'Garissa', 'Wajir', 'Mandera',
  'Baringo', 'West Pokot', 'Elgeyo Marakwet', 'Laikipia', 'Nakuru', 'Trans-Nzoia', 'Uasin Gishu',
  'Nandi', 'Kericho', 'Bomet', 'Kisumu', 'Siaya', 'Homa Bay', 'Kisii', 'Nyamira', 'Migori',
  'Nairobi', 'Machakos', 'Kiambu', 'Murang’a', 'Kajiado', 'Makueni', 'Tharaka Nithi', 'Nyandarua',
  'Embu', 'Meru', 'Kirinyaga', 'Kitui', 'Taita Taveta', 'Nyeri', 'Tana River', 'Kwale', 'Kilifi', 'Lamu'
]

// Override logic for Laikipia & Narok
const HUB_OVERRIDES = {
  Laikipia: { hops: 0, minGoats: 1, cost: 40000 },
  Narok: { hops: 5, minGoats: 1, cost: 40000 }
}

// ✅ normalize API responses to always return an array
function normalizeProductsResponse(data) {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.items)) return data.items
  return []
}

export default function Products({ initialProducts }) {
  const [products, setProducts] = useState(Array.isArray(initialProducts) ? initialProducts : [])
  const { user } = useContext(AuthContext)
  const router = useRouter()

  // county-based logistics
  const [county, setCounty] = useState('')
  const [hops, setHops] = useState(Infinity)
  const [minGoats, setMinGoats] = useState(1)
  const [transportCost, setTransportCost] = useState(0)

  // user-selected quantities
  const [quantities, setQuantities] = useState({})

  // — On mount: restore saved county & fee —
  useEffect(() => {
    if (typeof window === 'undefined') return
    const savedCounty = localStorage.getItem('efarmerke_county')
    const savedFee = localStorage.getItem('efarmerke_transport')
    if (savedCounty) {
      setCounty(savedCounty)
      const info = HUB_OVERRIDES[savedCounty] || getNearestHub(savedCounty)
      setHops(info.hops)
      setMinGoats(info.minGoats)
      if (savedFee) {
        const t = Number(savedFee)
        if (!isNaN(t)) setTransportCost(t)
      }
    }
  }, [])

  // — When county changes: recalc & persist defaults —
  useEffect(() => {
    if (!county) {
      setHops(Infinity)
      setMinGoats(1)
      setTransportCost(0)
      if (typeof window !== 'undefined') {
        localStorage.removeItem('efarmerke_county')
        localStorage.removeItem('efarmerke_transport')
      }
      return
    }

    const info = HUB_OVERRIDES[county] || getNearestHub(county)
    setHops(info.hops)
    setMinGoats(info.minGoats)

    const baseFee = info.hops > 3 ? info.cost : 300 * info.minGoats
    setTransportCost(baseFee)

    if (typeof window !== 'undefined') {
      localStorage.setItem('efarmerke_county', county)
      localStorage.setItem('efarmerke_transport', baseFee.toString())
    }
  }, [county])

  // ✅ MUCH lighter refresh strategy:
  // 1) fetch once on mount to update ISR content
  // 2) fetch again when tab becomes visible (user comes back)
  useEffect(() => {
    let alive = true

    const refresh = async () => {
      try {
        const res = await fetch('/api/products', { cache: 'no-store' })
        if (!res.ok) return
        const data = await res.json()
        const items = normalizeProductsResponse(data)
        if (alive) setProducts(items)
      } catch (err) {
        console.error('Failed to refresh products:', err)
      }
    }

    refresh()

    const onVis = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVis)

    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  // initialize quantities when products or minGoats change
  useEffect(() => {
    const init = {}
    ;(Array.isArray(products) ? products : []).forEach((p) => {
      init[p._id] = minGoats
    })
    setQuantities(init)
  }, [products, minGoats])

  const showAlert = (msg) => {
    if (typeof window !== 'undefined') alert(msg)
  }

  const handleAddToCart = (prod, qty) => {
    // 🔒 Block auction goats
    if (prod.source === 'auction') {
      showAlert(
        'This goat is part of an upcoming auction. Online ordering is not yet open. Please check back in about 7 days.'
      )
      return
    }

    if (!user) {
      router.push('/signin')
      return
    }
    if (!county) {
      showAlert('Please select your county first.')
      return
    }
    if (qty < minGoats) {
      showAlert(`For ${county}, minimum purchase is ${minGoats} goats.`)
      return
    }
    if (qty > (Number(prod.quantity) || 0)) {
      showAlert(`Only ${prod.quantity} goats available in stock.`)
      return
    }

    const CART_KEY = 'efarmerke_cart'
    const cart = JSON.parse(
      (typeof window !== 'undefined' ? localStorage.getItem(CART_KEY) : '[]') || '[]'
    )

    const idx = cart.findIndex((i) => i.id === prod._id)

    const item = {
      id: prod._id,
      name: prod.name,
      price: prod.price,
      gender: prod.gender,
      ageRange: prod.ageRange,
      image: prod.images?.[0] || '',
      quantity: qty
    }

    if (idx > -1) cart[idx] = item
    else cart.push(item)

    if (typeof window !== 'undefined') {
      localStorage.setItem(CART_KEY, JSON.stringify(cart))
    }

    const fee = hops > 3 ? transportCost : 300 * qty

    if (typeof window !== 'undefined') {
      localStorage.setItem('efarmerke_county', county)
      localStorage.setItem('efarmerke_transport', fee.toString())
    }

    // reserve stock briefly
    fetch('/api/products/reserve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: prod._id, quantity: qty, expiresIn: 300 })
    }).catch(console.error)

    // basic analytics
    fetch('/api/analytics/addToCart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: prod._id, quantity: qty })
    }).catch(console.error)

    showAlert(`Added ${qty} goat(s) to cart! Transport fee: KSh ${fee.toLocaleString()}`)
  }

  // ✅ compute available list without the "now" dependency that forces re-renders
  const available = useMemo(() => {
    const list = Array.isArray(products) ? products : []
    const nowMs = Date.now()

    return list.filter((p) => {
      const reservedMs = p?.reservedUntil ? new Date(p.reservedUntil).getTime() : 0
      const isReserved = reservedMs && reservedMs > nowMs
      return !p?.sold && !isReserved
    })
  }, [products])

  return (
    <>
      <Head>
        <title>EfarmerKE | Goats for Sale</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="container py-4">
        <div className="d-flex justify-content-between mb-3">
          <Link href="/" legacyBehavior prefetch={false}>
            <a className="btn btn-success">← Home</a>
          </Link>

          <Link href="/auctions" legacyBehavior prefetch={false}>
            <a className="btn btn-warning">🐐 Go to Auctions</a>
          </Link>
        </div>

        <h2 className="text-center text-primary mb-4">Available Goats</h2>

        <div className="mb-4">
          <label htmlFor="county" className="form-label">Your County:</label>
          <select
            id="county"
            className="form-select"
            value={county}
            onChange={(e) => setCounty(e.target.value)}
          >
            <option value="">-- Select County --</option>
            {COUNTIES.map((cn) => (
              <option key={cn} value={cn}>{cn}</option>
            ))}
          </select>
        </div>

        {county && (
          <p className="text-center text-muted mb-4">
            Hops: <strong>{hops}</strong> | Min goats: <strong>{minGoats}</strong> | Transport:{' '}
            <strong>KSh {transportCost.toLocaleString()}</strong>
          </p>
        )}

        <div className="row">
          {available.map((prod) => {
            const isAuction = prod.source === 'auction'
            const qtyVal = quantities[prod._id] ?? minGoats

            return (
              <div key={prod._id} className="col-md-4 mb-4">
                <div className="card h-100 shadow-sm">
                  {prod.images?.[0] ? (
                    <img
                      src={prod.images[0]}
                      alt={prod.name}
                      loading="lazy"
                      decoding="async"
                      className="card-img-top"
                      style={{ objectFit: 'cover', height: '220px' }}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none'
                      }}
                    />
                  ) : (
                    <div
                      style={{ height: 220 }}
                      className="d-flex align-items-center justify-content-center bg-light text-muted"
                    >
                      No image
                    </div>
                  )}

                  <div className="card-body d-flex flex-column">
                    <h5 className="card-title">{prod.name}</h5>

                    <p className="card-text fw-bold text-success">
                      KSH {Number(prod.price || 0).toLocaleString()}
                    </p>

                    <p><strong>Gender:</strong> {prod.gender || '—'}</p>
                    <p className="mb-2"><strong>Age:</strong> {prod.ageRange || '—'}</p>

                    {isAuction && (
                      <span className="badge bg-warning text-dark mb-2">
                        Auction goat – ordering opens on auction day
                      </span>
                    )}

                    <div className="mb-3">
                      <label htmlFor={`qty-${prod._id}`} className="form-label small">
                        Quantity
                      </label>
                      <input
                        id={`qty-${prod._id}`}
                        type="number"
                        className="form-control"
                        style={{ maxWidth: '100px' }}
                        min={minGoats}
                        max={prod.quantity}
                        value={qtyVal}
                        onChange={(e) =>
                          setQuantities((qs) => ({
                            ...qs,
                            [prod._id]: Number(e.target.value),
                          }))
                        }
                      />
                    </div>

                    <div className="mt-auto">
                      {/* ✅ disable prefetch to avoid background heavy loads */}
                      <Link href={`/products/${prod._id}`} prefetch={false} legacyBehavior>
                        <a className="btn text-white w-100 mb-2" style={{ backgroundColor: '#001f3f' }}>
                          View Details
                        </a>
                      </Link>

                      <button
                        className="btn btn-primary w-100"
                        onClick={() => handleAddToCart(prod, qtyVal)}
                      >
                        {isAuction ? 'Auction not yet open' : 'Add to Cart'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}

          {available.length === 0 && (
            <p className="text-center">No goats available right now.</p>
          )}
        </div>
      </div>
    </>
  )
}

// Static generation with ISR
export async function getStaticProps() {
  await dbConnect()

  const raw = await Product.find({}).lean()

  const initialProducts = raw.map((p) => ({
    _id: p._id.toString(),
    name: p.name,
    description: p.description,
    price: Number(p.price || 0),
    quantity: p.quantity ?? 0,
    gender: p.gender || null,
    ageRange: p.ageRange || null,
    images: Array.isArray(p.images) ? p.images : [],
    reservedUntil: p.reservedUntil?.toISOString?.() || null,
    sold: Boolean(p.sold),
    source: p.source || null,
  }))

  return {
    props: { initialProducts },
    revalidate: 60,
  }
}
