// pages/checkout.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useContext } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../context/AuthContext' // adjust path if needed

export default function Checkout() {
  const { user } = useContext(AuthContext)
  const [cart, setCart] = useState([])
  const [orders, setOrders] = useState([])
  const [formData, setFormData] = useState({
    customerName: '',
    phone: '',
    address: ''
  })

  const [processing, setProcessing] = useState(false)
  const [tracking, setTracking] = useState(null)
  const [orderStatus, setStatus] = useState(null)    // 'pending' | 'paid' | 'failed'
  const [failReason, setFailReason] = useState('')
  const [toast, setToast] = useState('')

  // New state to preserve totals after cart is cleared
  const [orderTotal,   setOrderTotal]   = useState(0)
  const [orderDeposit, setOrderDeposit] = useState(0)

  const CART_KEY   = 'efarmerke_cart'
  const ORDERS_KEY = 'efarmerke_orders'
  const router     = useRouter()

  // load cart & orders from localStorage
  useEffect(() => {
    setCart(JSON.parse(localStorage.getItem(CART_KEY) || '[]'))
    setOrders(JSON.parse(localStorage.getItem(ORDERS_KEY) || '[]'))
  }, [])

  const showToast = msg => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  const total = cart.reduce((sum, i) => sum + i.price * i.quantity, 0)
  const depositAmount = Math.round(total * 0.5)

  const handleChange = e =>
    setFormData(f => ({ ...f, [e.target.name]: e.target.value }))

  async function initiateMpesaPayment(phone, amount) {
    const res = await fetch('/api/pay/mpesa/initiate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, amount })
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }))
      throw new Error(err.error || res.statusText)
    }
    return res.json()
  }

  const handleSubmit = async e => {
    e.preventDefault()
    if (!user) {
      showToast('Please sign in to place an order.')
      return
    }

    setProcessing(true)
    showToast('Initiating 50% deposit M‑Pesa payment…')

    const deposit = depositAmount

    // capture totals before cart is cleared
    setOrderTotal(total)
    setOrderDeposit(deposit)

    try {
      // 1) kick off STK Push for 50% deposit
      const resp = await initiateMpesaPayment(formData.phone, deposit)
      const { CheckoutRequestID, ResponseCode } = resp

      if (ResponseCode === '0') {
        showToast('Approve payment on your phone…')

        // build our order object
        const order = {
          user:      user.id,
          ...formData,
          tracking:  CheckoutRequestID,
          cart,
          placedAt:  new Date().toISOString(),
          status:    'pending',
          total,
          paid: deposit,
          balance: total - deposit
        }

        // 2) persist locally
        const updated = [...orders, order]
        localStorage.setItem(ORDERS_KEY, JSON.stringify(updated))
        localStorage.setItem(CART_KEY, JSON.stringify([]))
        setOrders(updated)
        setCart([])

        // 3) persist in Mongo **before** we start polling
        await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(order)
        })

        // 4) now start polling
        setTracking(CheckoutRequestID)
        setStatus('pending')
      } else {
        showToast('Payment initiation failed')
      }
    } catch (err) {
      console.error(err)
      showToast('Error: ' + err.message)
    } finally {
      setProcessing(false)
    }
  }

  // — Poll for status updates every 2s, with 30‑second timeout fallback —
  useEffect(() => {
    if (!tracking) return

    const start = Date.now()
    const iv = setInterval(async () => {
      if (Date.now() - start > 30_000) {
        clearInterval(iv)
        setStatus('failed')
        setFailReason('Payment timed out (no confirmation received).')
        return
      }

      try {
        // Correct URL construction with back‑ticks
        const res = await fetch(`/api/orders/${tracking}`, {
          cache: 'no-store'
        })
        if (res.status >= 400) throw new Error('Order lookup failed')

        const { status, failedReason } = await res.json()
        if (status === 'paid' || status === 'failed') {
          setStatus(status)
          if (status === 'failed') setFailReason(failedReason)
          clearInterval(iv)
        }
      } catch (err) {
        console.error('Status poll error:', err)
      }
    }, 2000)

    return () => clearInterval(iv)
  }, [tracking])

  // — Pending Screen —
  if (tracking && orderStatus === 'pending') {
    return (
      <div className="container py-4">
        <Head><title>Waiting for Payment… • EfarmerKE</title></Head>
        <h2>Waiting for payment…</h2>
        <p>Please approve the STK prompt on your phone.</p>
        <p>Your tracking code: <strong>{tracking}</strong></p>
        <p><em>Checking status…</em></p>
      </div>
    )
  }

  // — Success Screen —
  if (orderStatus === 'paid') {
    const balance = orderTotal - orderDeposit

    return (
      <div className="container py-4">
        <Head><title>Thank You • EfarmerKE</title></Head>
        <h2>Thank you, {formData.customerName}!</h2>
        <p>Your 50% deposit of KSH {orderDeposit.toLocaleString()} was successful.</p>
        <p><strong>Tracking Code:</strong> {tracking}</p>
        <p className="text-success">
          Remaining balance of KSH {balance.toLocaleString()} will be paid on delivery.
        </p>
        <button className="btn btn-success mt-3" onClick={() => router.push('/products')}>
          Back to Goats
        </button>
      </div>
    )
  }

  // — Failure Screen —
  if (orderStatus === 'failed') {
    return (
      <div className="container py-4">
        <Head><title>Payment Failed • EfarmerKE</title></Head>
        <h2>Payment Failed</h2>
        <p>Reason: {failReason}</p>
        <button className="btn btn-primary" onClick={() => setStatus(null)}>
          Try Again
        </button>
      </div>
    )
  }

  // — Default: Checkout Form & Summary —
  return (
    <>
      <Head>
        <title>Checkout • EfarmerKE</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="container py-4">
        <Link href="/products" legacyBehavior>
          <a className="btn btn-success mb-4">← Browse Goats</a>
        </Link>

        <h2 className="mb-4">Checkout</h2>

        {cart.length === 0 ? (
          <p>Your cart is empty.</p>
        ) : (
          <>
            <p className="alert alert-info">
              You’re paying a <strong>50% deposit</strong> now. Remaining KSH {(orderTotal - orderDeposit).toLocaleString() || (total - depositAmount).toLocaleString()} due on delivery.
            </p>

            <table className="table mb-4">
              <thead className="table-light">
                <tr>
                  <th></th><th>Item</th><th>Unit Price</th><th>Qty</th><th>Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {cart.map(item => (
                  <tr key={item.id}>
                    <td>
                      <img
                        src={item.image}
                        alt={item.name}
                        style={{ width:50, height:50, objectFit:'cover' }}
                        className="rounded"
                      />
                    </td>
                    <td>{item.name}</td>
                    <td>KSH {item.price.toLocaleString()}</td>
                    <td>{item.quantity}</td>
                    <td>KSH {(item.price * item.quantity).toLocaleString()}</td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={4} className="text-end fw-bold">Total:</td>
                  <td className="fw-bold">KSH {total.toLocaleString()}</td>
                </tr>
              </tbody>
            </table>

            <form onSubmit={handleSubmit} className="mb-4">
              <div className="mb-3">
                <label htmlFor="customerName" className="form-label">Full Name</label>
                <input
                  id="customerName"
                  name="customerName"
                  type="text"
                  className="form-control"
                  required
                  value={formData.customerName}
                  onChange={handleChange}
                  disabled={processing}
                />
              </div>
              <div className="mb-3">
                <label htmlFor="phone" className="form-label">Phone Number</label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  className="form-control"
                  required
                  placeholder="07xxxxxxxx or 2547xxxxxxxxx"
                  value={formData.phone}
                  onChange={handleChange}
                  disabled={processing}
                />
              </div>
              <div className="mb-3">
                <label htmlFor="address" className="form-label">Delivery Address</label>
                <textarea
                  id="address"
                  name="address"
                  rows="2"
                  className="form-control"
                  required
                  value={formData.address}
                  onChange={handleChange}
                  disabled={processing}
                />
              </div>
              <button type="submit" className="btn btn-success" disabled={processing}>
                {processing
                  ? 'Processing…'
                  : `Pay 50% Deposit (KSH ${depositAmount.toLocaleString()})`}
              </button>
            </form>
          </>
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div className="position-fixed bottom-0 end-0 p-3" style={{ zIndex:2000 }}>
          <div className="toast show text-white bg-dark border-0 align-items-center">
            <div className="d-flex">
              <div className="toast-body">{toast}</div>
              <button
                type="button"
                className="btn-close btn-close-white me-2 m-auto"
                onClick={() => setToast('')}
              />
            </div>
          </div>
        </div>
      )}
    </>
  )
}
