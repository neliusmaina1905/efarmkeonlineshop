// pages/cart.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/router'

export default function Cart() {
  const [cart, setCartState]             = useState([])
  const [transportCost, setTransportCost] = useState(0)
  const [county, setCounty]               = useState('')
  const router                            = useRouter()
  const CART_KEY                          = 'efarmerke_cart'

  // Load cart + transport info
  useEffect(() => {
    if (typeof window === 'undefined') return
    const stored = localStorage.getItem(CART_KEY)
    setCartState(stored ? JSON.parse(stored) : [])

    const t = parseInt(localStorage.getItem('efarmerke_transport') || '0', 10)
    setTransportCost(isNaN(t) ? 0 : t)

    setCounty(localStorage.getItem('efarmerke_county') || '')
  }, [])

  const changeQty = (id, delta) => { /* …unchanged… */ }
  const removeItem = async id => { /* …unchanged… */ }
  const updateCart = () => { /* …unchanged… */ }
  useEffect(() => { updateCart(); const iv = setInterval(updateCart,1000); return ()=>clearInterval(iv) }, [])

  const handleCheckout = () => router.push('/checkout')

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
        {cart.length === 0 ? (
          <p>Your cart is empty.</p>
        ) : (
          <>
            {/* Optional: show selected county */}
            {county && (
              <p className="text-muted">
                Shipping from <strong>{county}</strong>
              </p>
            )}

            <table className="table">
              <thead>
                <tr>
                  <th></th><th>Item</th><th>Unit Price</th><th>Qty</th><th>Subtotal</th><th></th>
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
                    <td>KSH {(item.price * item.quantity).toLocaleString()}</td>
                    <td>
                      <button className="btn btn-sm btn-outline-danger" onClick={()=>removeItem(item.id)}>✕</button>
                    </td>
                  </tr>
                ))}

                {/* transport fee row */}
                <tr>
                  <td colSpan={4} className="text-end fw-bold">Transport:</td>
                  <td colSpan={2} className="fw-bold">KSH {transportCost.toLocaleString()}</td>
                </tr>

                {/* grand total row */}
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
