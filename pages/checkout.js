// pages/checkout.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useContext } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../context/AuthContext'
import { Elements } from '@stripe/react-stripe-js'
import { loadStripe } from '@stripe/stripe-js'
import CardDepositForm from '../components/CardDepositForm'

// Initialize Stripe once
const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)

export default function Checkout() {
  const { user }        = useContext(AuthContext)
  const router          = useRouter()
  const [cart, setCart] = useState([])

  // form data (shared by both flows)
  const [formData, setFormData] = useState({
    customerName: '',
    phone: '',
    address: ''
  })
  const handleChange = e =>
    setFormData(fd => ({ ...fd, [e.target.name]: e.target.value }))

  // which method?
  const [method, setMethod] = useState('mpesa')

  // MPESA state
  const [tracking, setTracking]   = useState(null)
  const [status, setStatus]       = useState(null)  // 'pending' | 'paid' | 'failed'
  const [failReason, setFail]     = useState('')
  const [completedOrder, setDone] = useState(null)
  const [toast, setToast]         = useState('')

  const showToast = msg => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // load cart from localStorage
  useEffect(() => {
    setCart(JSON.parse(localStorage.getItem('efarmerke_cart') || '[]'))
  }, [])

  const total         = cart.reduce((s,i) => s + i.price * i.quantity, 0)
  const depositAmount = Math.round(total * 0.5)

  // — M‑Pesa flow —
  async function handleMpesa(e) {
    e.preventDefault()
    if (!user) {
      showToast('Please sign in to place an order.')
      return
    }
    setStatus('pending')
    showToast('Initiating M‑Pesa payment…')

    try {
      const resp = await fetch('/api/pay/mpesa/initiate', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ phone: formData.phone, amount: depositAmount })
      })
      if (!resp.ok) throw new Error('Initiation failed')
      const { CheckoutRequestID, ResponseCode } = await resp.json()
      if (ResponseCode !== '0') throw new Error('STK Push failed')

      showToast('Approve on phone…')
      // build & save order
      const order = {
        user:     user.id,
        ...formData,
        tracking: CheckoutRequestID,
        cart,
        placedAt: new Date().toISOString(),
        status:   'pending',
        total,
        paid:     depositAmount,
        balance:  total - depositAmount
      }
      // persist locally + server
      const existing = JSON.parse(localStorage.getItem('efarmerke_orders') || '[]')
      localStorage.setItem('efarmerke_orders', JSON.stringify([...existing, order]))
      localStorage.setItem('efarmerke_cart', '[]')
      await fetch('/api/orders', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(order)
      })
      setDone(order)
      setTracking(CheckoutRequestID)
    } catch (err) {
      setStatus('failed')
      setFail(err.message)
      showToast('Error: ' + err.message)
    }
  }

  // poll MPESA result
  useEffect(() => {
    if (!tracking || method !== 'mpesa') return
    const iv = setInterval(async () => {
      const res = await fetch(`/api/orders/${tracking}`, { cache:'no-store' })
      if (res.ok) {
        const { status: s, failedReason } = await res.json()
        if (s === 'paid' || s === 'failed') {
          clearInterval(iv)
          setStatus(s)
          if (s === 'failed') setFail(failedReason)
        }
      }
    }, 2000)
    return () => clearInterval(iv)
  }, [tracking, method])

  // — Card success handler —
  const onCardSuccess = async paymentIntent => {
    showToast('Card payment succeeded!')
    const order = {
      user:     user.id,
      ...formData,
      tracking: paymentIntent.id,
      cart,
      placedAt: new Date().toISOString(),
      status:   'paid',
      total,
      paid:     depositAmount,
      balance:  total - depositAmount
    }
    await fetch('/api/orders', {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(order)
    })
    setDone(order)
    setStatus('paid')
  }

  // — Render states —
  if (tracking && status === 'pending') {
    return (
      <div className="container py-4">
        <Head><title>Waiting for Payment… • EfarmerKE</title></Head>
        <h2>Waiting for payment…</h2>
        <p>Please complete the prompt on your device.</p>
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
        <button className="btn btn-success" onClick={()=>router.push('/products')}>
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
        <button className="btn btn-primary" onClick={()=>setStatus(null)}>
          Try Again
        </button>
      </div>
    )
  }

  // — Default form & picker —
  return (
    <>
      <Head><title>Checkout • EfarmerKE</title></Head>
      <div className="container py-4">
        <Link href="/products"><a className="btn btn-success mb-4">← Browse Goats</a></Link>
        <h2 className="mb-4">Checkout</h2>

        {cart.length === 0
          ? <p>Your cart is empty.</p>
          : (
            <>
              {/* method picker */}
              <div className="mb-4">
                <label className="me-3">
                  <input
                    type="radio"
                    checked={method==='mpesa'}
                    onChange={()=>setMethod('mpesa')}
                  /> M‑Pesa
                </label>
                <label>
                  <input
                    type="radio"
                    checked={method==='card'}
                    onChange={()=>setMethod('card')}
                  /> Credit/Debit Card
                </label>
              </div>

              {/* shared customer form */}
              <form
                className="mb-4"
                onSubmit={method==='mpesa' ? handleMpesa : e=>e.preventDefault()}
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

                {method === 'mpesa' && (
                  <button type="submit" className="btn btn-success">
                    Pay 50% Deposit (KSH {depositAmount.toLocaleString()}) via M‑Pesa
                  </button>
                )}
              </form>

              {/* Card form (Stripe Elements) */}
              {method === 'card' && (
                <Elements stripe={stripePromise}>
                  <CardDepositForm
                    amount={depositAmount * 100}      // in kobo
                    onSuccess={onCardSuccess}
                    onError={msg => showToast(msg)}
                  />
                </Elements>
              )}
            </>
          )}
      </div>

      {toast && (
        <div className="position-fixed bottom-0 end-0 p-3" style={{ zIndex:2000 }}>
          <div className="toast show">{toast}</div>
        </div>
      )}
    </>
  )
}
