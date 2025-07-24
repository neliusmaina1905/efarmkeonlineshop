// pages/cart.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import getNearestHub from '../lib/getNearestHub'

export default function Cart() {
  const [cart, setCart]                   = useState([])
  const [county, setCounty]               = useState('')
  const [transportCost, setTransportCost] = useState(0)
  const router                            = useRouter()
  const CART_KEY                          = 'efarmerke_cart'
  const COUNTY_KEY                        = 'efarmerke_county'

  // Load cart & county on mount
  useEffect(() => {
    if (typeof window === 'undefined') return
    const storedCart = localStorage.getItem(CART_KEY)
    setCart(storedCart ? JSON.parse(storedCart) : [])
    setCounty(localStorage.getItem(COUNTY_KEY) || '')
  }, [])

  // Persist cart helper
  const persistCart = newCart => {
    setCart(newCart)
    localStorage.setItem(CART_KEY, JSON.stringify(newCart))
  }

  // Release expired reservations & cleanup
  const updateCart = () => {
    const now = Date.now()
    const valid = []
    cart.forEach(item => {
      if (!item.reservedUntil || new Date(item.reservedUntil).getTime() > now) {
        valid.push(item)
      } else {
        fetch('/api/products/release', {
          method: 'POST',
          headers: { 'Content-Type':'application/json' },
          body: JSON.stringify({ id: item.id })
        }).catch(console.error)
      }
    })
    if (valid.length !== cart.length) {
      persistCart(valid)
    }
  }

  useEffect(() => {
    updateCart()
    const iv = setInterval(updateCart, 1000)
    return () => clearInterval(iv)
  }, [cart])

  // Recalculate transport cost whenever cart or county changes
  useEffect(() => {
    if (!county) {
      setTransportCost(0)
      return
    }
    const totalGoats = cart.reduce((sum, i) => sum + i.quantity, 0)
    const info = getNearestHub(county)
    if (info.hops > 3) {
      setTransportCost(40000)
    } else {
      setTransportCost(300 * totalGoats)
    }
  }, [cart, county])

  const changeQty = (id, delta) => {
    const updated = cart.map(item =>
      item.id === id
        ? { ...item, quantity: Math.max(1, item.quantity + delta) }
        : item
    )
    persistCart(updated)
  }

  const removeItem = id => {
    fetch('/api/products/release', {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ id })
    }).catch(console.error)
    const updated = cart.filter(item => item.id !== id)
    persistCart(updated)
  }

  const handleCheckout = () => {
    const itemsTotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0)
    const grandTotal = itemsTotal + transportCost
    localStorage.setItem('efarmerke_grandTotal', grandTotal.toString())
    router.push('/checkout')
  }

  const itemsTotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0)
  const grandTotal = itemsTotal + transportCost
  const cartCount  = cart.reduce((sum, i) => sum + i.quantity, 0)

  return (
    <>
      <Head>
        <title>EfarmerKE | Your Cart</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </Head>

      <div className="container py-4">
        <h2>Your Cart ({cartCount})</h2>

        {county && (
          <p className="text-muted">
            Shipping from <strong>{county}</strong>
          </p>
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
                      <img
                        src={item.image}
                        alt={item.name}
                        width={60}
                        height={60}
                        style={{ objectFit:'cover', borderRadius:4 }}
                      />
                    </td>
                    <td>{item.name}</td>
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
                      >✕</button>
                    </td>
                  </tr>
                ))}

                <tr>
                  <td colSpan={6} className="text-end fw-bold">Transport:</td>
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

            <div className="text-end">
              <button className="btn btn-success" onClick={handleCheckout}>
                Checkout
              </button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
