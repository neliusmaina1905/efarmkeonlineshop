// pages/cart.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/router'
import getNearestHub from '../lib/getNearestHub'

const CART_KEY   = 'efarmerke_cart'
const COUNTY_KEY = 'efarmerke_county'
const AUCTION_MIN_QTY = 25
const AUCTION_FLAT_TRANSPORT = 40000
const PER_GOAT_RATE = 300 // used when not beyond 1 hop

export default function Cart() {
  const router = useRouter()
  const [cart, setCart] = useState([])
  const [county, setCounty] = useState('')
  const [transportCost, setTransportCost] = useState(0)
  const [blockedMsg, setBlockedMsg] = useState('')

  // Load cart & county once
  useEffect(() => {
    if (typeof window === 'undefined') return
    setCart(JSON.parse(localStorage.getItem(CART_KEY) || '[]'))
    setCounty(localStorage.getItem(COUNTY_KEY) || '')
  }, [])

  // Persist cart helper
  const persistCart = (next) => {
    setCart(next)
    if (typeof window !== 'undefined') {
      localStorage.setItem(CART_KEY, JSON.stringify(next))
    }
  }

  // Basic totals
  const {
    itemsTotal,
    cartCount,
    auctionGoats,
    hasAuction,
  } = useMemo(() => {
    const itemsTotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0)
    const cartCount  = cart.reduce((sum, i) => sum + i.quantity, 0)
    const auctionGoats = cart
      .filter(i => i.isAuction) // product page sets this for auction items
      .reduce((sum, i) => sum + i.quantity, 0)
    const hasAuction = auctionGoats > 0
    return { itemsTotal, cartCount, auctionGoats, hasAuction }
  }, [cart])

  // Apply auction hops rules for transport
  useEffect(() => {
    if (!county || !cart.length) {
      setTransportCost(0)
      setBlockedMsg('')
      return
    }

    let hops = 0
    try {
      const info = getNearestHub(county) // from Baringo
      hops = info.hops || 0
    } catch {
      hops = 0
    }

    // default: not blocked
    let block = ''

    if (hasAuction) {
      if (hops > 1) {
        // Beyond 1 hop: flat transport + minimum 25 goats (auction only)
        setTransportCost(AUCTION_FLAT_TRANSPORT)
        if (auctionGoats < AUCTION_MIN_QTY) {
          block = `Auction rule: minimum ${AUCTION_MIN_QTY} goats required for your county (${county}).`
        }
      } else {
        // Same county or ≤1 hop: per-goat rate for auction goats
        setTransportCost(PER_GOAT_RATE * auctionGoats)
      }
    } else {
      // No auction items — leave your existing policy (per-goat on everything or 0)
      // If you want per-goat even for catalog items, uncomment next line:
      // setTransportCost(PER_GOAT_RATE * cartCount)
      setTransportCost(0)
    }

    setBlockedMsg(block)
  }, [county, cart, hasAuction, auctionGoats])

  const changeQty = (id, delta) => {
    const updated = cart.map(item => {
      if (item.id !== id) return item
      const nextQty = Math.max(1, item.quantity + delta)
      return { ...item, quantity: nextQty }
    })
    persistCart(updated)
  }

  const removeItem = (id) => {
    // Best effort release
    fetch('/api/products/release', {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ id }),
    }).catch(() => {})
    persistCart(cart.filter(i => i.id !== id))
  }

  const handleCheckout = () => {
    if (blockedMsg) {
      alert(blockedMsg)
      return
    }
    const grandTotal = itemsTotal + transportCost
    if (typeof window !== 'undefined') {
      localStorage.setItem('efarmerke_grandTotal', String(grandTotal))
    }
    router.push('/checkout')
  }

  const grandTotal = itemsTotal + transportCost

  return (
    <>
      <Head>
        <title>EfarmerKE | Your Cart</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="container py-4">
        <h2>Your Cart ({cartCount})</h2>

        {county ? (
          <p className="text-muted">Shipping from <strong>{county}</strong></p>
        ) : (
          <p className="text-muted">
            Tip: Select your county on the listings page to see transport & rules.
          </p>
        )}

        {hasAuction && (
          <div className="alert alert-info py-2">
            <div className="small">
              <strong>Auction rules</strong>: Beyond 1 hop from Baringo &rarr; flat
              transport <strong>KSh {AUCTION_FLAT_TRANSPORT.toLocaleString()}</strong> and
              minimum <strong>{AUCTION_MIN_QTY}</strong> goats (auction items only).
              You currently have <strong>{auctionGoats}</strong> auction goat(s).
            </div>
          </div>
        )}

        {blockedMsg && (
          <div className="alert alert-warning">{blockedMsg}</div>
        )}

        {cart.length === 0 ? (
          <p>Your cart is empty. <Link href="/products">Browse goats</Link></p>
        ) : (
          <>
            <table className="table align-middle">
              <thead>
                <tr>
                  <th></th>
                  <th>Item</th>
                  <th>Gender</th>
                  <th>Age</th>
                  <th>Unit Price</th>
                  <th style={{width:140}}>Qty</th>
                  <th>Subtotal</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {cart.map(item => (
                  <tr key={item.id}>
                    <td>
                      <img
                        src={item.image}
                        alt={item.name}
                        width={60}
                        height={60}
                        style={{ objectFit:'cover', borderRadius:4 }}
                      />
                    </td>
                    <td>
                      {item.name}
                      {item.isAuction && (
                        <span className="badge bg-secondary ms-2">Auction</span>
                      )}
                    </td>
                    <td>{item.gender || '—'}</td>
                    <td>{item.ageRange || '—'}</td>
                    <td>KSH {item.price.toLocaleString()}</td>
                    <td>
                      <div className="d-flex align-items-center">
                        <button
                          className="btn btn-light btn-sm"
                          onClick={() => changeQty(item.id, -1)}
                        >–</button>
                        <span className="mx-2">{item.quantity}</span>
                        <button
                          className="btn btn-light btn-sm"
                          onClick={() => changeQty(item.id, +1)}
                        >+</button>
                      </div>
                    </td>
                    <td>KSH {(item.price * item.quantity).toLocaleString()}</td>
                    <td>
                      <button
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => removeItem(item.id)}
                        title="Remove"
                      >✕</button>
                    </td>
                  </tr>
                ))}

                <tr>
                  <td colSpan={6} className="text-end fw-bold">
                    Transport{hasAuction ? ' (auction rules)' : ''}:
                  </td>
                  <td colSpan={2} className="fw-bold">
                    KSH {transportCost.toLocaleString()}
                  </td>
                </tr>
                <tr>
                  <td colSpan={6} className="text-end fs-5 fw-bold">Grand Total:</td>
                  <td colSpan={2} className="fs-5 fw-bold">
                    KSH {grandTotal.toLocaleString()}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="d-flex justify-content-between">
              <Link href="/products" className="btn btn-outline-secondary">
                ← Continue Shopping
              </Link>
              <button
                className="btn btn-success"
                onClick={handleCheckout}
                disabled={!!blockedMsg}
                title={blockedMsg || 'Proceed to checkout'}
              >
                Checkout
              </button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
