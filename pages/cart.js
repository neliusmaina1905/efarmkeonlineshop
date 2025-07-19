// pages/cart.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/router'

export default function Cart() {
  const [cart, setCartState] = useState([])
  const [toastMessage, setToastMessage] = useState('')
  const [showToast, setShowToast] = useState(false)
  const router = useRouter()
  const CART_KEY = 'efarmerke_cart'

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
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: item.id })
        }).catch(err => console.error('release failed', err))
      }
    })

    // sync storage + state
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

  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <>
      <Head>
        <title>EfarmerKE | Your Cart</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <link
          href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;600&display=swap"
          rel="stylesheet"
        />
        <style>{`
          * { margin: 0; padding: 0; box-sizing: border-box; }
          html, body { height: 100%; font-family: 'Poppins', sans-serif; }
          body { background: #f5f5f5; color: #333; }
          .container { max-width: 900px; margin: 2rem auto; padding: 0 1rem; background: #fff; border-radius: .5rem; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
          h2 { padding: 1.5rem; font-weight: 600; border-bottom: 1px solid #e2e8f0; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 1.5rem; }
          th, td { padding: .75rem 1rem; text-align: left; border-bottom: 1px solid #eee; vertical-align: middle; }
          th { background: #f0f4f8; font-weight: 500; }
          td img { width: 60px; height: 60px; object-fit: cover; border-radius: .25rem; }
          .qty-controls { display: flex; align-items: center; }
          .qty-controls button { background: #e2e8f0; border: none; padding: .25rem .5rem; margin: 0 .25rem; cursor: pointer; border-radius: .25rem; transition: background .2s; }
          .qty-controls button:hover { background: #cbd5e1; }
          .remove-btn { background: transparent; border: none; color: #e53e3e; cursor: pointer; font-size: 1rem; transition: color .2s; }
          .remove-btn:hover { color: #c53030; }
          .total { text-align: right; font-weight: 600; font-size: 1.25rem; margin-bottom: 1rem; }
          .btn-checkout { display: block; background: #38a169; color: #fff; padding: .75rem 1.5rem; border: none; border-radius: .5rem; cursor: pointer; font-size: 1rem; margin: 0 auto 2rem; transition: background-color .2s, transform .2s; }
          .btn-checkout:hover { background: #2f855a; transform: translateY(-2px); }
          .empty { padding: 2rem; text-align: center; color: #718096; }
          #toast { position: fixed; bottom: 2rem; right: 2rem; background: rgba(0,0,0,0.8); color: #fff; padding: .75rem 1.25rem; border-radius: .5rem; opacity: 0; pointer-events: none; transition: opacity .3s; z-index: 200; }
          #toast.show { opacity: 1; pointer-events: auto; }
        `}</style>
      </Head>

      <div className="container">
        <h2>Your Cart ({cartCount})</h2>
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
              <p className="total">Total: KSH {total.toLocaleString()}</p>
              <button className="btn-checkout" onClick={handleCheckout}>Checkout</button>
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
