// pages/checkout.js

import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useContext } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../context/AuthContext'
import { loadStripe } from '@stripe/stripe-js'
import {
  Elements,
  CardElement,
  useStripe,
  useElements
} from '@stripe/react-stripe-js'

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PK)

function StripeCardForm({ amount, onSuccess, onError }) {
  const stripe = useStripe()
  const elements = useElements()
  const [busy, setBusy] = useState(false)

  const handleCardPay = async e => {
    e.preventDefault()
    if (!stripe || !elements) return
    setBusy(true)

    try {
      // 1) Create PaymentIntent on backend
      const { clientSecret } = await fetch(
        '/api/pay/stripe/create-payment-intent',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount })
        }
      ).then(r => r.json())

      // 2) Confirm card payment
      const { error, paymentIntent } = await stripe.confirmCardPayment(
        clientSecret,
        { payment_method: { card: elements.getElement(CardElement) } }
      )

      if (error) {
        onError(error.message)
      } else if (paymentIntent.status === 'succeeded') {
        onSuccess(paymentIntent)
      }
    } catch (err) {
      onError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleCardPay} className="mb-4">
      <div className="mb-3">
        <CardElement options={{ style: { base: { fontSize: '16px' } } }} />
      </div>
      <button type="submit" className="btn btn-primary" disabled={!stripe || busy}>
        {busy
          ? 'Processing…'
          : `Pay 50% Deposit (KSH ${(amount / 100).toLocaleString()}) with Card`}
      </button>
    </form>
  )
}

export default function Checkout() {
  const { user } = useContext(AuthContext)
  const router = useRouter()

  // Cart & total
  const [cart, setCart] = useState([])
  const [total, setTotal] = useState(0)
  useEffect(() => {
    if (typeof window === 'undefined') return
    setCart(JSON.parse(localStorage.getItem('efarmerke_cart') || '[]'))
    const stored = parseInt(localStorage.getItem('efarmerke_grandTotal') || '0', 10)
    setTotal(isNaN(stored) ? 0 : stored)
  }, [])

  const depositAmount = Math.round(total * 0.5)

  // Form data (added county)
  const [formData, setForm] = useState({
    customerName: '',
    phone: '',
    address: '',
    county: ''            // ← New: county field
  })
  const handleChange = e =>
    setForm(fd => ({ ...fd, [e.target.name]: e.target.value }))

  // Payment method & state
  const [method, setMethod] = useState('mpesa')
  const [tracking, setTracking] = useState(null)
  const [status, setStatus] = useState(null)   // 'pending'|'paid'|'failed'
  const [failReason, setFail] = useState('')
  const [completedOrder, setDone] = useState(null)
  const [toast, setToast] = useState('')

  const showToast = msg => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // Flat transport fee (you can calculate or collect this too)
  const transportFee = 0

  // ────────────────────────────────────────────────────────────────────────────
  // M‑Pesa payment & order POST
  // ────────────────────────────────────────────────────────────────────────────
  async function handleMpesa(e) {
    e.preventDefault()
    if (!user) {
      showToast('Please sign in to place an order.')
      return
    }
    setStatus('pending')
    showToast('Initiating M‑Pesa payment…')

    try {
      // 1) STK Push
      const resp = await fetch('/api/pay/mpesa/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: formData.phone, amount: depositAmount })
      })
      if (!resp.ok) throw new Error('Initiation failed')
      const { CheckoutRequestID, ResponseCode } = await resp.json()
      if (ResponseCode !== '0') throw new Error('STK Push failed')

      showToast('Approve on phone…')

      // 2) Build order *exactly* for your API
      const order = {
        user:         user.id,
        customerName: formData.customerName,
        phone:        formData.phone,
        county:       formData.county,        // ← must send county
        transportFee,                         // ← must send transportFee
        items:        cart,                   // ← renamed from cart → items
        total,
        paid:         depositAmount,
        balance:      total - depositAmount
      }

      // local persistence & cart clear
      localStorage.setItem(
        'efarmerke_orders',
        JSON.stringify([
          ...(JSON.parse(localStorage.getItem('efarmerke_orders') || '[]')),
          order
        ])
      )
      localStorage.removeItem('efarmerke_cart')

      // 3) POST to your orders API
      await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(order)
      })

      // 4) Decrement inventory
      for (const item of cart) {
        await fetch('/api/products/update-quantity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id:          item.id,
            decrementBy: item.quantity
          })
        })
      }

      setDone(order)
      setTracking(CheckoutRequestID)
    } catch (err) {
      showToast('Error: ' + err.message)
      setStatus('failed')
      setFail(err.message)
    }
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Card payment success → same POST shape
  // ────────────────────────────────────────────────────────────────────────────
  const onCardSuccess = async pi => {
    showToast('Card payment succeeded!')
    const order = {
      user:         user.id,
      customerName: formData.customerName,
      phone:        formData.phone,
      county:       formData.county,
      transportFee,
      items:        cart,
      total,
      paid:         depositAmount,
      balance:      total - depositAmount,
      tracking:     pi.id
    }

    // POST order
    await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order)
    })

    // decrement inventory
    for (const item of cart) {
      await fetch('/api/products/update-quantity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id:          item.id,
          decrementBy: item.quantity
        })
      })
    }

    localStorage.removeItem('efarmerke_cart')
    setDone(order)
    setStatus('paid')
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Display pending / success / failure screens...
  // ────────────────────────────────────────────────────────────────────────────
  if (tracking && status === 'pending') {
    return (
      <div className="container py-4">
        <Head><title>Waiting for Payment… • EfarmerKE</title></Head>
        <h2>Waiting for payment…</h2>
        <p>Please approve the prompt on your phone.</p>
      </div>
    )
  }
  if (status === 'paid' && completedOrder) {
    return (
      <div className="container py-4">
        <Head><title>Thank You • EfarmerKE</title></Head>
        <h2>Thank you, {completedOrder.customerName}!</h2>
        <p>Your 50% deposit of KSH {completedOrder.paid.toLocaleString()} was successful.</p>
        <p className="text-success">
          Remaining KSH {completedOrder.balance.toLocaleString()} due on delivery.
        </p>
        <button className="btn btn-success" onClick={() => router.push('/products')}>
          Back to Goats
        </button>
      </div>
    )
  }
  if (status === 'failed') {
    return (
      <div className="container py-4">
        <Head><title>Payment Failed • EfarmerKE</title></Head>
        <h2>Payment Failed</h2>
        <p>{failReason}</p>
        <button className="btn btn-primary" onClick={() => setStatus(null)}>
          Try Again
        </button>
      </div>
    )
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Main checkout form
  // ────────────────────────────────────────────────────────────────────────────
  return (
    <>
      <Head><title>Checkout • EfarmerKE</title></Head>
      <div className="container py-4">
        <Link href="/products"><a className="btn btn-success mb-4">← Browse Goats</a></Link>
        <h2>Checkout</h2>

        {cart.length === 0 ? (
          <p>Your cart is empty.</p>
        ) : (
          <>
            <div className="mb-4">
              <label className="me-3">
                <input
                  type="radio"
                  checked={method === 'mpesa'}
                  onChange={() => setMethod('mpesa')}
                /> M‑Pesa
              </label>
              <label>
                <input
                  type="radio"
                  checked={method === 'card'}
                  onChange={() => setMethod('card')}
                /> Credit/Debit Card
              </label>
            </div>

            <form
              className="mb-4"
              onSubmit={method === 'mpesa' ? handleMpesa : e => e.preventDefault()}
            >
              <div className="mb-3">
                <label>Full Name</label>
                <input
                  name="customerName"
                  className="form-control"
                  required
                  value={formData.customerName}
                  onChange={handleChange}
                />
              </div>
              <div className="mb-3">
                <label>Phone Number</label>
                <input
                  name="phone"
                  type="tel"
                  className="form-control"
                  required
                  placeholder="07xxxxxxxx or 2547xxxxxxxxx"
                  value={formData.phone}
                  onChange={handleChange}
                />
              </div>
              <div className="mb-3">
                <label>Delivery Address</label>
                <textarea
                  name="address"
                  className="form-control"
                  rows={2}
                  required
                  value={formData.address}
                  onChange={handleChange}
                />
              </div>
              <div className="mb-3">
                <label>County</label>
                <input
                  name="county"
                  className="form-control"
                  required
                  placeholder="e.g. Nairobi"
                  value={formData.county}
                  onChange={handleChange}
                />
              </div>

              {method === 'mpesa' && (
                <button type="submit" className="btn btn-success">
                  Pay 50% Deposit (KSH {depositAmount.toLocaleString()}) with M‑Pesa
                </button>
              )}
            </form>

            {method === 'card' && (
              <Elements stripe={stripePromise}>
                <StripeCardForm
                  amount={depositAmount * 100}
                  onSuccess={onCardSuccess}
                  onError={msg => showToast(msg)}
                />
              </Elements>
            )}
          </>
        )}
      </div>

      {toast && (
        <div className="position-fixed bottom-0 end-0 p-3" style={{ zIndex: 2000 }}>
          <div className="toast show">{toast}</div>
        </div>
      )}
    </>
  )
}
