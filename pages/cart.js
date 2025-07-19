// pages/cart.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import getNearestHub from '../lib/getNearestHub'

export default function Cart() {
  const [cart, setCartState]         = useState([])
  const [county, setCounty]          = useState('')
  const [transportCost, setTransportCost] = useState(0)
  const [toastMessage, setToastMessage]   = useState('')
  const [showToast, setShowToast]         = useState(false)
  const router = useRouter()
  const CART_KEY   = 'efarmerke_cart'
  const COUNTY_KEY = 'efarmerke_county'

  // load cart & county from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return
    const raw = localStorage.getItem(CART_KEY)
    setCartState(raw ? JSON.parse(raw) : [])
    const savedCounty = localStorage.getItem(COUNTY_KEY) || ''
    setCounty(savedCounty)
  }, [])

  // whenever county changes, recompute transport cost
  useEffect(() => {
    if (!county) {
      setTransportCost(0)
      return
    }
    const info = getNearestHub(county)
    setTransportCost(info.cost)
  }, [county])

  const getCart = () => {
    if (typeof window === 'undefined') return []
    const raw = localStorage.getItem(CART_KEY)
    return raw ? JSON.parse(raw) : []
  }

  const setCart = newCart => {
    localStorage.setItem(CART_KEY, JSON.stringify(newCart))
    setCartState(newCart)
  }

  const updateCart = () => {
    const current = getCart()
    const now     = Date.now()
    const valid   = []

    current.forEach(item => {
      if (!item.reservedUntil || new Date(item.reservedUntil).getTime() > now) {
        valid.push(item)
      } else {
        // release expired reservation
        fetch('/api/products/release', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: item.id })
        }).catch(console.error)
      }
    })

    setCart(valid)
  }

  useEffect(() => {
    updateCart()
    const iv = setInterval(updateCart, 1000)
    return () => clearInterval(iv)
  }, [])

  const changeQty = (id, delta) => {
    const updated = cart.map(item =>
      item.id === id
        ? { ...item, quantity: Math.max(1, item.quantity + delta) }
        : item
    )
    setCart(updated)
    showToastMessage('Quantity updated')
  }

  const removeItem = async id => {
    try {
      await fetch('/api/products/release', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      })
    } catch (err) {
      console.error('release failed', err)
    }
    const updated = cart.filter(item => item.id !== id)
    setCart(updated)
    showToastMessage('Item removed from cart')
  }

  const showToastMessage = msg => {
    setToastMessage(msg)
    setShowToast(true)
    setTimeout(() => setShowToast(false), 2000)
  }

  const handleCheckout = () => {
    router.push('/checkout')
  }

  const total     = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <>
      <Head>
        <title>EfarmerKE | Your Cart</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        {/* ...styles omitted for brevity... */}
      </Head>

      <div className="container">
        <h2>Your Cart ({cartCount})</h2>

        {/* Show or choose county if not yet set */}
        {!county && (
          <div className="mb-3">
            <label>Your County:</label>
            <input
              type="text"
              placeholder="Enter your county"
              className="form-control"
              onBlur={e => {
                const c = e.target.value.trim()
                if (c) {
                  localStorage.setItem(COUNTY_KEY, c)
                  setCounty(c)
                }
              }}
            />
            <small className="text-muted"># This sets transport fee</small>
          </div>
        )}

        <div id="cart-items">
          {cart.length === 0 ? (
            <p className="empty">Your cart is empty.</p>
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th></th><th>Item</th><th>Unit Price</th><th>Qty</th><th>Subtotal</th><th></th>
                  </tr>
                </thead>
                <tbody>
                  {cart.map(item => (
                    <tr key={item.id}>
                      <td><img src={item.image} alt={item.name} /></td>
                      <td>{item.name}</td>
                      <td>KSH {item.price.toLocaleString()}</td>
                      <td>
                        <div className="qty-controls">
                          <button onClick={() => changeQty(item.id, -1)}>–</button>
                          {item.quantity}
                          <button onClick={() => changeQty(item.id, +1)}>+</button>
                        </div>
                      </td>
                      <td>KSH {(item.price * item.quantity).toLocaleString()}</td>
                      <td>
                        <button className="remove-btn" onClick={() => removeItem(item.id)}>
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* costs breakdown */}
              <p className="total">Items Total: KSH {total.toLocaleString()}</p>
              {county && (
                <p className="total">Transport: KSH {transportCost.toLocaleString()}</p>
              )}
              {county && (
                <p className="total">
                  Grand Total: KSH {(total + transportCost).toLocaleString()}
                </p>
              )}

              <button
                className="btn-checkout"
                onClick={handleCheckout}
                disabled={!county}
              >
                {county
                  ? 'Proceed to Checkout'
                  : 'Enter County to Continue'}
              </button>
            </>
          )}
        </div>
      </div>

      <div id="toast" className={showToast ? 'show' : ''}>
        {toastMessage}
      </div>
    </>
  )
}
