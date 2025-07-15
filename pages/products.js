// pages/products.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useContext } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../context/AuthContext'
import getNearestHub, { MAX_BY_HUB } from '../lib/getNearestHub'
import dbConnect from '../lib/mongodb'
import Product from '../models/Product'

export default function Products({ initialProducts }) {
  const [products, setProducts] = useState(initialProducts)
  const { user } = useContext(AuthContext)
  const router = useRouter()

  const [hub, setHub] = useState(null)
  const [maxGoats, setMaxGoats] = useState(1)

  // pagination state
  const perPage = 9
  const [page, setPage] = useState(1)

  // nearest hub on mount
  useEffect(() => {
    getNearestHub()
      .then(({ hub: nearestHub }) => {
        setHub(nearestHub)
        setMaxGoats(MAX_BY_HUB[nearestHub] ?? 1)
      })
      .catch(() => {
        setHub(null)
        setMaxGoats(1)
      })
  }, [])

  // throttled polling: every 10s
  useEffect(() => {
    let iv
    async function refresh() {
      try {
        const res = await fetch('/api/products')
        if (res.ok) setProducts(await res.json())
      } catch (err) {
        console.error('refresh failed', err)
      }
    }
    refresh()
    iv = setInterval(refresh, 10_000)
    return () => clearInterval(iv)
  }, [])

  const handleAddToCart = prod => {
    if (!user) {
      router.push('/signin')
      return
    }

    const CART_KEY = 'efarmerke_cart'
    const cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]')
    const idx = cart.findIndex(i => i.id === prod._id)
    const newQty = idx > -1 ? cart[idx].quantity + 1 : 1

    if (newQty > maxGoats) {
      return alert(
        `As you’re closest to ${hub || 'a hub'}, you may only add up to ${maxGoats} goats.`
      )
    }

    if (idx > -1) {
      cart[idx].quantity = newQty
    } else {
      cart.push({
        id:       prod._id,
        name:     prod.name,
        price:    prod.price,
        image:    prod.images?.[0] || '',
        quantity: 1,
      })
    }
    localStorage.setItem(CART_KEY, JSON.stringify(cart))

    fetch('/api/products/reserve', {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ id: prod._id, expiresIn: 300 })
    }).catch(console.error)

    alert(
      `Added to cart—and reserved for 5 minutes!\nMax ${maxGoats} goats from ${hub}.`
    )
  }

  const now = Date.now()
  const available = products.filter(p => {
    if (p.sold) return false
    if (!p.reservedUntil) return true
    return new Date(p.reservedUntil).getTime() <= now
  })

  const paginated = available.slice(0, page * perPage)

  return (
    <>
      <Head>
        <title>EfarmerKE | Goats for Sale</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="container py-4">
        <div className="mb-3 text-end">
          <Link href="/" prefetch={false} legacyBehavior>
            <a className="btn btn-success">← Home</a>
          </Link>
        </div>

        <h2 className="text-center text-primary mb-4">Available Goats</h2>
        {hub && (
          <p className="text-center text-muted">
            Nearest hub: <strong>{hub}</strong>. You may add up to{' '}
            <strong>{maxGoats}</strong> goats.
          </p>
        )}

        <div className="row">
          {paginated.map(prod => (
            <div key={prod._id} className="col-md-4 mb-4">
              <div className="card h-100 shadow-sm">
                <img
                  src={prod.images?.[0] || ''}
                  loading="lazy"
                  className="card-img-top"
                  alt={prod.name}
                  style={{ objectFit: 'cover', height: '220px' }}
                />
                <div className="card-body d-flex flex-column">
                  <h5 className="card-title">{prod.name}</h5>
                  <p className="card-text fw-bold text-success">
                    KSH {prod.price.toLocaleString()}
                  </p>
                  <div className="mt-auto">
                    <Link href={`/products/${prod._id}`} prefetch={false} legacyBehavior>
                      <a
                        className="btn text-white w-100 mb-2"
                        style={{ backgroundColor: '#001f3f' }}
                      >
                        View Details
                      </a>
                    </Link>
                    <button
                      onClick={() => handleAddToCart(prod)}
                      className="btn btn-primary w-100"
                    >
                      Add to Cart
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
          {paginated.length === 0 && (
            <p className="text-center">No goats available right now.</p>
          )}
        </div>

        {paginated.length < available.length && (
          <div className="text-center mt-3">
            <button
              onClick={() => setPage(prev => prev + 1)}
              className="btn btn-outline-primary"
            >
              Load More
            </button>
          </div>
        )}
      </div>
    </>
  )
}

// ----------------------------------------------------------------
// Static generation with ISR
// ----------------------------------------------------------------
export async function getStaticProps() {
  await dbConnect()
  const raw = await Product.find({}).lean()
  const initialProducts = raw.map(p => ({
    _id:           p._id.toString(),
    name:          p.name,
    price:         p.price,
    images:        p.images || [],
    reservedUntil: p.reservedUntil?.toISOString() || null,
    sold:          p.sold || false,
  }))
  return {
    props: { initialProducts },
    revalidate: 60, // regenerate at most once per minute
  }
}
