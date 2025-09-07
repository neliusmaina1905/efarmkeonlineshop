// pages/cart.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/router'

// We do NOT recompute hops here. We trust what was stored on the cart item.
const CART_KEY   = 'efarmerke_cart'
const COUNTY_KEY = 'efarmerke_auction_county' // aligned with product page

// Defaults if item didn't store minRequired (fallback to mapping rule)
const MIN_IF_ZERO_HOPS = 1
const MIN_IF_GT0_HOPS  = 25

// Transport fees
const PER_GOAT_AT_0_HOPS = 300
const FLAT_1_TO_3_HOPS   = 7500
const FLAT_4PLUS_HOPS    = 40000
const LORRY_CAPACITY     = 100 // NEW

export default function Cart() {
  const router = useRouter()
  const [cart, setCart] = useState([])
  const [county, setCounty] = useState('')

  // Load cart & county on mount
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

  // Derived info
  const { itemsTotal, countGoats, auctionItems, firstAuction } = useMemo(() => {
    const itemsTotal = cart.reduce((sum, i) => sum + (i.price || 0) * (i.quantity || 0), 0)
    const countGoats = cart.reduce((sum, i) => sum + (i.quantity || 0), 0)
    const auctionItems = cart.filter(i => i.source === 'auction')
    const firstAuction = auctionItems[0] || null
    return { itemsTotal, countGoats, auctionItems, firstAuction }
  }, [cart])

  // Compute transport fee from saved hops.
  const transportCost = useMemo(() => {
    if (auctionItems.length) {
      const hops = Number(auctionItems[0]?.auctionHops ?? 0)
      const totalAuctionQty = auctionItems.reduce((s, i) => s + (i.quantity || 0), 0)
      if (hops === 0) return PER_GOAT_AT_0_HOPS * totalAuctionQty
      if (hops >= 1 && hops <= 3) return FLAT_1_TO_3_HOPS
      // 4+ hops => per lorry (ceil by 100 goats)
      const lorries = Math.ceil(totalAuctionQty / LORRY_CAPACITY)
      return lorries * FLAT_4PLUS_HOPS
    } else {
      // Non-auction cart (keep simple per-goat rule)
      const totalQty = cart.reduce((s, i) => s + (i.quantity || 0), 0)
      return PER_GOAT_AT_0_HOPS * totalQty
    }
  }, [cart, auctionItems])

  // Quantity & removal
  const changeQty = (id, delta) => {
    const updated = cart.map(item =>
      item.id === id ? { ...item, quantity: Math.max(1, (item.quantity || 1) + delta) } : item
    )
    persistCart(updated)
  }

  const removeItem = (id) => {
    // Best-effort release on server
    fetch('/api/products/release', {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ id })
    }).catch(() => {})
    persistCart(cart.filter(i => i.id !== id))
  }

  const grandTotal = itemsTotal + transportCost

  // Enforce minimums for auction carts based on saved hops/minRequired
  const currentHops = Number(firstAuction?.auctionHops ?? 0)
  const totalAuctionQty = auctionItems.reduce((s, i) => s + (i.quantity || 0), 0)
  const minRequired =
    firstAuction?.transportMeta?.minRequired ??
    (currentHops === 0 ? MIN_IF_ZERO_HOPS : MIN_IF_GT0_HOPS)
  const minNotMet =
    auctionItems.length > 0 &&
    totalAuctionQty < minRequired

  const handleCheckout = () => {
    if (minNotMet) {
      alert(`Minimum ${minRequired} goats required for delivery (based on your auction destination).`)
      return
    }
    if (typeof window !== 'undefined') {
      localStorage.setItem('efarmerke_grandTotal', String(grandTotal))
    }
    router.push('/checkout')
  }

  // ⬇️ Decide where "Continue Shopping" should go
  const continueHref = auctionItems.length ? '/auctions' : '/products'
  const continueLabel = auctionItems.length ? '← Continue Shopping (Auctions)' : '← Continue Shopping (Market)'

  return (
    <>
      <Head>
        <title>EfarmerKE | Your Cart</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </Head>

      <div className="container py-4">
        <div className="d-flex justify-content-between align-items-center">
          <h2>Your Cart ({countGoats})</h2>
          <Link href={continueHref} className="btn btn-outline-secondary">
            {continueLabel}
          </Link>
        </div>

        {(county || firstAuction?.auctionCounty) && (
          <p className="text-muted">
            {/* CHANGED: 'from' -> 'to' */}
            Shipping to <strong>{firstAuction?.auctionCounty || county}</strong>
            {firstAuction ? ` • hops: ${currentHops}` : ''}
          </p>
        )}

        {/* Auction banner (matches product page wording & rule) */}
        {firstAuction && (
          <div className="alert alert-info my-3">
            <strong>Auction delivery via Baringo Hub.</strong>{' '}
            {currentHops === 0 ? (
              <>0 hops: Transport <strong>KSh {PER_GOAT_AT_0_HOPS.toLocaleString()}</strong> per goat.</>
            ) : currentHops <= 3 ? (
              <>1–3 hops: Flat transport <strong>KSh {FLAT_1_TO_3_HOPS.toLocaleString()}</strong>, minimum <strong>{minRequired}</strong> goats.</>
            ) : (
              <>
                4+ hops: Transport <strong>KSh {FLAT_4PLUS_HOPS.toLocaleString()}</strong> per 100 goats (rounded up),
                minimum <strong>{minRequired}</strong> goats.
              </>
            )}
            {(firstAuction?.auctionCounty || county) && (
              <> &nbsp;County: <strong>{firstAuction?.auctionCounty || county}</strong> • hops: <strong>{currentHops}</strong>.</>
            )}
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
                        <img
                          src={item.image}
                          alt={item.name}
                          width={60}
                          height={60}
                          style={{ objectFit:'cover', borderRadius:4 }}
                        />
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
                Minimum quantity for delivery is <strong>{minRequired}</strong> goats based on your auction destination.
                Please increase your quantity to continue.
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
