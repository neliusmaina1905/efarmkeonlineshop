// pages/cart.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/router'
import getNearestHub from '../lib/getNearestHub'

const CART_KEY   = 'efarmerke_cart'
const COUNTY_KEY = 'efarmerke_county'

// Auction transport policy (Baringo hub)
const AUCTION_MIN_QTY_BEYOND_1_HOP = 25
const AUCTION_FLAT_COST_BEYOND_1_HOP = 40000
const PER_GOAT_WITHIN_1_HOP = 300 // tweak if you want a different rate

export default function Cart() {
  const router = useRouter()
  const [cart, setCart] = useState([])
  const [county, setCounty] = useState('')
  const [transportCost, setTransportCost] = useState(0)
  const [hops, setHops] = useState(null)

  // load cart + county
  useEffect(() => {
    if (typeof window === 'undefined') return
    setCart(JSON.parse(localStorage.getItem(CART_KEY) || '[]'))
    setCounty(localStorage.getItem(COUNTY_KEY) || '')
  }, [])

  const persistCart = (newCart) => {
    setCart(newCart)
    if (typeof window !== 'undefined') {
      localStorage.setItem(CART_KEY, JSON.stringify(newCart))
    }
  }

  // derived totals
  const totals = useMemo(() => {
    const itemsTotal = cart.reduce((sum, i) => sum + (i.price || 0) * (i.quantity || 0), 0)
    const countGoats = cart.reduce((sum, i) => sum + (i.quantity || 0), 0)
    const isAuctionCart = cart.some(i => i.source === 'auction')
    return { itemsTotal, countGoats, isAuctionCart }
  }, [cart])

  // compute hops (from Baringo hub) when county changes
  useEffect(() => {
    if (!county) { setHops(null); return }
    try {
      const info = getNearestHub(county) // your function already returns { hops }
      setHops(info.hops ?? null)
    } catch {
      setHops(null)
    }
  }, [county])

  // transport rule
  useEffect(() => {
    if (!county || hops == null) { setTransportCost(0); return }

    if (totals.isAuctionCart) {
      if (hops > 1) {
        setTransportCost(AUCTION_FLAT_COST_BEYOND_1_HOP)
      } else {
        setTransportCost(PER_GOAT_WITHIN_1_HOP * totals.countGoats)
      }
    } else {
      // catalog behaviour (keep your old rule or change as you like)
      setTransportCost(PER_GOAT_WITHIN_1_HOP * totals.countGoats)
    }
  }, [county, hops, totals.isAuctionCart, totals.countGoats])

  // quantity, remove
  const changeQty = (id, delta) => {
    const updated = cart.map(item =>
      item.id === id ? { ...item, quantity: Math.max(1, (item.quantity || 1) + delta) } : item
    )
    persistCart(updated)
  }

  const removeItem = (id) => {
    // best-effort release on server
    fetch('/api/products/release', {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ id })
    }).catch(() => {})
    persistCart(cart.filter(i => i.id !== id))
  }

  const grandTotal = totals.itemsTotal + transportCost
  const minNotMet = totals.isAuctionCart && hops > 1 && totals.countGoats < AUCTION_MIN_QTY_BEYOND_1_HOP

  const handleCheckout = () => {
    if (minNotMet) {
      alert(`Minimum ${AUCTION_MIN_QTY_BEYOND_1_HOP} goats required for delivery beyond 1 hop from Baringo.`)
      return
    }
    if (typeof window !== 'undefined') {
      localStorage.setItem('efarmerke_grandTotal', String(grandTotal))
    }
    router.push('/checkout')
  }

  return (
    <>
      <Head>
        <title>EfarmerKE | Your Cart</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </Head>

      <div className="container py-4">
        <div className="d-flex justify-content-between align-items-center">
          <h2>Your Cart ({totals.countGoats})</h2>
          <Link href="/products" className="btn btn-outline-secondary">← Continue Shopping</Link>
        </div>

        {county && (
          <p className="text-muted">Shipping from <strong>{county}</strong>{hops != null ? ` • hops: ${hops}` : ''}</p>
        )}

        {totals.isAuctionCart && hops != null && (
          <div className="alert alert-info">
            <strong>Auction delivery via Baringo Hub.</strong>{' '}
            {hops > 1
              ? <>Beyond 1 hop: Flat transport <strong>KSh {AUCTION_FLAT_COST_BEYOND_1_HOP.toLocaleString()}</strong>, minimum <strong>{AUCTION_MIN_QTY_BEYOND_1_HOP}</strong> goats.</>
              : <>Within 1 hop: Transport <strong>KSh {PER_GOAT_WITHIN_1_HOP.toLocaleString()}</strong> per goat.</>
            }
          </div>
        )}

        {cart.length === 0 ? (
          <p>Your cart is empty.</p>
        ) : (
          <>
            <table className="table">
              <thead>
                <tr>
                  <th></th>
                  <th>Item</th>
                  <th>Gender</th>
                  <th>Age</th>
                  <th>Unit Price</th>
                  <th>Qty</th>
                  <th>Subtotal</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {cart.map(item => (
                  <tr key={item.id}>
                    <td>
                      {item.image ? (
                        <img src={item.image} alt={item.name} width={60} height={60}
                          style={{ objectFit:'cover', borderRadius:4 }} />
                      ) : null}
                    </td>
                    <td>
                      {item.name}
                      {item.source === 'auction' && (
                        <span className="badge bg-secondary ms-2">auction</span>
                      )}
                    </td>
                    <td>{item.gender || '—'}</td>
                    <td>{item.ageRange || '—'}</td>
                    <td>KSH {Number(item.price || 0).toLocaleString()}</td>
                    <td>
                      <div className="d-flex align-items-center">
                        <button className="btn btn-light btn-sm" onClick={() => changeQty(item.id, -1)}>–</button>
                        <span className="mx-2">{item.quantity}</span>
                        <button className="btn btn-light btn-sm" onClick={() => changeQty(item.id, +1)}>+</button>
                      </div>
                    </td>
                    <td>KSH {(Number(item.price || 0) * Number(item.quantity || 0)).toLocaleString()}</td>
                    <td>
                      <button className="btn btn-sm btn-outline-danger" onClick={() => removeItem(item.id)}>✕</button>
                    </td>
                  </tr>
                ))}

                <tr>
                  <td colSpan={6} className="text-end fw-bold">Transport:</td>
                  <td colSpan={2} className="fw-bold">KSH {transportCost.toLocaleString()}</td>
                </tr>
                <tr>
                  <td colSpan={6} className="text-end fs-5 fw-bold">Grand Total:</td>
                  <td colSpan={2} className="fs-5 fw-bold">KSH {grandTotal.toLocaleString()}</td>
                </tr>
              </tbody>
            </table>

            {minNotMet && (
              <div className="alert alert-warning">
                Minimum quantity for delivery beyond 1 hop from Baringo is{' '}
                <strong>{AUCTION_MIN_QTY_BEYOND_1_HOP}</strong> goats. Please increase your quantity to continue.
              </div>
            )}

            <div className="text-end">
              <button className="btn btn-success" disabled={minNotMet} onClick={handleCheckout}>
                Checkout
              </button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
