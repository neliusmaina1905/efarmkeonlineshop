// pages/cart.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import getNearestHub from '../lib/getNearestHub'

export default function Cart() {
  const [cart, setCart]     = useState([])
  const [county, setCounty] = useState('')
  const [transportCost, setTransportCost] = useState(0)
  const router = useRouter()
  const CART_KEY   = 'efarmerke_cart'
  const COUNTY_KEY = 'efarmerke_county'

  // 1️⃣ Load cart & county on mount
  useEffect(() => {
    if (typeof window === 'undefined') return
    setCart(JSON.parse(localStorage.getItem(CART_KEY) || '[]'))
    setCounty(localStorage.getItem(COUNTY_KEY) || '')
  }, [])

  // 2️⃣ Whenever cart or county changes, recalc transport
  useEffect(() => {
    if (!county) {
      setTransportCost(0)
      return
    }
    const totalGoats = cart.reduce((sum, i) => sum + i.quantity, 0)
    const { hops }   = getNearestHub(county)
    // flat fee for > 3 hops
    const cost =
      hops > 3
        ? 300 * totalGoats  // you said >3 is also per-head? adjust if flat
        : 300 * totalGoats
    setTransportCost(cost)
  }, [cart, county])

  // 3️⃣ Persist cart back to storage
  const persistCart = newCart => {
    setCart(newCart)
    localStorage.setItem(CART_KEY, JSON.stringify(newCart))
  }

  // 4️⃣ Release expired reservations
  const updateCart = () => {
    const now = Date.now()
    const valid = []
    cart.forEach(item => {
      if (!item.reservedUntil || new Date(item.reservedUntil).getTime() > now) {
        valid.push(item)
      } else {
        fetch('/api/products/release', {
          method: 'POST',
          headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ id: item.id })
        }).catch(console.error)
      }
    })
    if (valid.length !== cart.length) persistCart(valid)
  }
  useEffect(() => {
    updateCart()
    const iv = setInterval(updateCart, 1000)
    return () => clearInterval(iv)
  }, [cart])

  // helpers
  const changeQty = (id, delta) => {
    persistCart(cart.map(item =>
      item.id === id
        ? { ...item, quantity: Math.max(1, item.quantity + delta) }
        : item
    ))
  }
  const removeItem = id => {
    fetch('/api/products/release', {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ id })
    }).catch(console.error)
    persistCart(cart.filter(i => i.id !== id))
  }

  // 5️⃣ Compute totals
  const itemsTotal = cart.reduce((s,i) => s + i.price*i.quantity, 0)
  const grandTotal = itemsTotal + transportCost
  const cartCount  = cart.reduce((s,i) => s + i.quantity, 0)

  // 6️⃣ Persist the **grand** total for checkout
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('efarmerke_total', grandTotal.toString())
    }
  }, [grandTotal])

  const handleCheckout = () => router.push('/checkout')

  return (
    <>
      <Head><title>Your Cart • EfarmerKE</title></Head>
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
                  <th></th><th>Item</th><th>Unit Price</th>
                  <th>Qty</th><th>Subtotal</th><th></th>
                </tr>
              </thead>
              <tbody>
                {cart.map(item => (
                  <tr key={item.id}>
                    <td>
                      <img
                        src={item.image}
                        alt={item.name}
                        width={60} height={60}
                        style={{ objectFit:'cover', borderRadius:4 }}
                      />
                    </td>
                    <td>{item.name}</td>
                    <td>KSH {item.price.toLocaleString()}</td>
                    <td>
                      <div className="d-flex align-items-center">
                        <button className="btn btn-light btn-sm" onClick={()=>changeQty(item.id,-1)}>–</button>
                        <span className="mx-2">{item.quantity}</span>
                        <button className="btn btn-light btn-sm" onClick={()=>changeQty(item.id,1)}>+</button>
                      </div>
                    </td>
                    <td>KSH {(item.price*item.quantity).toLocaleString()}</td>
                    <td>
                      <button className="btn btn-sm btn-outline-danger" onClick={()=>removeItem(item.id)}>✕</button>
                    </td>
                  </tr>
                ))}

                <tr>
                  <td colSpan={4} className="text-end fw-bold">Transport:</td>
                  <td colSpan={2} className="fw-bold">KSH {transportCost.toLocaleString()}</td>
                </tr>
                <tr>
                  <td colSpan={4} className="text-end fs-5 fw-bold">Grand Total:</td>
                  <td colSpan={2} className="fs-5 fw-bold">KSH {grandTotal.toLocaleString()}</td>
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
