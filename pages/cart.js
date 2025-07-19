// pages/cart.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/router'

export default function Cart() {
  const [cart, setCartState]       = useState([])
  const [transportCost, setTransportCost] = useState(0)
  const [toastMessage, setToastMessage]   = useState('')
  const [showToast, setShowToast]         = useState(false)
  const router = useRouter()
  const CART_KEY = 'efarmerke_cart'

  // read transport fee from localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const t = parseInt(localStorage.getItem('efarmerke_transport') || '0', 10)
      setTransportCost(isNaN(t) ? 0 : t)
    }
  }, [])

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
    const now = Date.now()
    const valid = []

    current.forEach(item => {
      if (!item.reservedUntil || new Date(item.reservedUntil).getTime() > now) {
        valid.push(item)
      } else {
        // release expired reservation
        fetch('/api/products/release', {
          method: 'POST',
          headers: { 'Content-Type':'application/json' },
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
        headers: { 'Content-Type':'application/json' },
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

  // compute totals
  const itemsTotal  = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const grandTotal  = itemsTotal + transportCost
  const cartCount   = cart.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <>
      <Head>
        <title>EfarmerKE | Your Cart</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </Head>

      <div className="container py-4">
        <h2>Your Cart ({cartCount})</h2>

        {cart.length === 0 ? (
          <p>Your cart is empty.</p>
        ) : (
          <>
            <table className="table">
              <thead>
                <tr>
                  <th></th>
                  <th>Item</th>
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
                        style={{ objectFit: 'cover', borderRadius: '4px' }}
                      />
                    </td>
                    <td>{item.name}</td>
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

                {/* Transport row */}
                <tr>
                  <td colSpan={4} className="text-end fw-bold">Transport:</td>
                  <td colSpan={2} className="fw-bold">
                    KSH {transportCost.toLocaleString()}
                  </td>
                </tr>

                {/* Grand total row */}
                <tr>
                  <td colSpan={4} className="text-end fs-5 fw-bold">Grand Total:</td>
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

      {/* Toast */}
      <div
        id="toast"
        className={`position-fixed bottom-0 end-0 p-3 ${showToast ? 'show' : ''}`}
        style={{ zIndex: 2000 }}
      >
        <div className="toast-body bg-dark text-white rounded">
          {toastMessage}
        </div>
      </div>
    </>
  )
}
