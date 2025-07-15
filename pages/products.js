// pages/products.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useContext } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../context/AuthContext'

// You’ll need these two files in your project
import dbConnect from '../lib/mongodb'
import Product from '../models/Product'

export default function Products({ initialProducts }) {
  const [products, setProducts] = useState(initialProducts)
  const { user } = useContext(AuthContext)
  const router = useRouter()

  // Poll the server every 5 seconds for updated reservations or sold-outs
  useEffect(() => {
    let iv
    async function refresh() {
      try {
        const res = await fetch('/api/products')
        if (res.ok) {
          const data = await res.json()
          setProducts(data)
        } else {
          console.warn(`/api/products returned status ${res.status}`)
        }
      } catch (err) {
        console.error('fetch /api/products failed:', err)
      }
    }

    refresh()
    iv = setInterval(refresh, 5000) // every 5 seconds
    return () => clearInterval(iv)
  }, [])

  const handleAddToCart = prod => {
    if (!user) {
      router.push('/signin')
      return
    }

    const CART_KEY = 'efarmerke_cart'
    const current = JSON.parse(localStorage.getItem(CART_KEY) || '[]')
    const idx = current.findIndex(item => item.id === prod._id)
    if (idx > -1) {
      current[idx].quantity += 1
    } else {
      current.push({
        id:       prod._id,
        name:     prod.name,
        price:    prod.price,
        image:    prod.images?.[0] || prod.image,
        quantity: 1,
      })
    }
    localStorage.setItem(CART_KEY, JSON.stringify(current))

    // Reserve on server for 5 minutes
    fetch('/api/products/reserve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: prod._id, expiresIn: 300 })
    }).catch(err => console.error('reserve failed', err))

    alert('Added to cart—and reserved for 5 minutes!')
  }

  const now = Date.now()
  const available = products.filter(p => {
    if (p.sold) return false
    if (!p.reservedUntil) return true
    return new Date(p.reservedUntil).getTime() <= now
  })

  return (
    <>
      <Head>
        <title>EfarmerKE | Goats for Sale</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="container py-4">
        {/* Home button */}
        <div className="mb-3 text-end">
          <Link href="/" legacyBehavior>
            <a className="btn btn-success">← Home</a>
          </Link>
        </div>

        <h2 className="text-center text-primary mb-4">Available Goats</h2>
        <div className="row">
          {available.length === 0 && (
            <p className="text-center">No goats are available right now.</p>
          )}
          {available.map(prod => (
            <div key={prod._id} className="col-md-4 mb-4">
              <div className="card h-100 shadow-sm">
                <img
                  src={prod.images?.[0] || prod.image}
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
                    <Link href={`/products/${prod._id}`} legacyBehavior>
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
        </div>
      </div>
    </>
  )
}

// ----------------------------------------------------------------
// THIS RUNS SERVER-SIDE — no browser or fetch() pitfalls!
// ----------------------------------------------------------------
export async function getServerSideProps() {
  await dbConnect()

  // fetch all products, including reservedUntil and sold flags
  const raw = await Product.find({}).lean()
  const initialProducts = raw.map(p => ({
    _id:           p._id.toString(),
    name:          p.name,
    price:         p.price,
    images:        p.images || [],
    reservedUntil: p.reservedUntil?.toISOString() || null,
    sold:          p.sold || false,
  }))

  return { props: { initialProducts } }
}
