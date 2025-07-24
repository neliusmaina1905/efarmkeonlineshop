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

// import your raw JSON as an object: { CountyName: { ConstituencyName: [ wards... ] } }
import LOCATIONS from '../data/locations.json'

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
      // 1) Create a PaymentIntent on your backend
      const { clientSecret } = await fetch(
        '/api/pay/stripe/create-payment-intent',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount })
        }
      ).then(r => r.json())
      // 2) Confirm with the card data
      const { error, paymentIntent } = await stripe.confirmCardPayment(
        clientSecret,
        { payment_method: { card: elements.getElement(CardElement) } }
      )
      if (error) onError(error.message)
      else if (paymentIntent.status === 'succeeded') onSuccess(paymentIntent)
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
      <button
        type="submit"
        className="btn btn-primary"
        disabled={!stripe || busy}
      >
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

  // load cart & total
  const [cart, setCart]   = useState([])
  const [total, setTotal] = useState(0)
  useEffect(() => {
    if (typeof window === 'undefined') return
    setCart(JSON.parse(localStorage.getItem('efarmerke_cart') || '[]'))
    const stored = parseInt(localStorage.getItem('efarmerke_grandTotal') || '0', 10)
    setTotal(isNaN(stored) ? 0 : stored)
  }, [])
  const depositAmount = Math.round(total * 0.5)

  // form fields
  const [form, setForm] = useState({
    customerName: '',
    phone:        '',
    county:       '',
    constituency: '',
    ward:         '',
    town:         ''
  })
  const handleChange = e =>
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))

  // derive dropdown lists
  const counties       = Object.keys(LOCATIONS)
  const [constituencies, setConstituencies] = useState([])
  const [wards, setWards]                   = useState([])

  // when county changes
  useEffect(() => {
    if (form.county) {
      setConstituencies(Object.keys(LOCATIONS[form.county]))
    } else {
      setConstituencies([])
    }
    // reset downstream
    setForm(f => ({ ...f, constituency: '', ward: '' }))
    setWards([])
  }, [form.county])

  // when constituency changes
  useEffect(() => {
    if (form.county && form.constituency) {
      setWards(LOCATIONS[form.county][form.constituency] || [])
    } else {
      setWards([])
    }
    setForm(f => ({ ...f, ward: '' }))
  }, [form.constituency])

  // build single address string
  const getAddressString = () =>
    `${form.county}, ${form.constituency}, ${form.ward}, ${form.town}`

  // payment states
  const [method, setMethod]       = useState('mpesa')
  const [tracking, setTracking]   = useState(null)
  const [status, setStatus]       = useState(null)
  const [failReason, setFail]     = useState('')
  const [completedOrder, setDone] = useState(null)
  const [toast, setToast]         = useState('')

  const showToast = msg => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // helper to post order & decrement stock
  const postOrder = async paidAmount => {
    const payload = {
      user:         user.id,
      customerName: form.customerName,
      phone:        form.phone,
      address:      getAddressString(),
      cart,
      tracking,
      status:       'paid',
      placedAt:     new Date().toISOString(),
      total,
      paid:         paidAmount,
      balance:      total - paidAmount
    }
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body:   JSON.stringify(payload)
    })
    if (!res.ok) throw new Error('Order creation failed')

    await Promise.all(
      cart.map(item =>
        fetch('/api/products/update-quantity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: item.id, decrementBy: item.quantity })
        })
      )
    )

    localStorage.removeItem('efarmerke_cart')
    return payload
  }

  // M‑Pesa STK Push
  async function handleMpesa(e) {
    e.preventDefault()
    if (!user) return showToast('Please sign in to place an order.')
    setStatus('pending')
    showToast('Initiating M‑Pesa payment…')
    try {
      const resp = await fetch('/api/pay/mpesa/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: form.phone, amount: depositAmount })
      })
      if (!resp.ok) throw new Error('Initiation failed')
      const { CheckoutRequestID, ResponseCode } = await resp.json()
      if (ResponseCode !== '0') throw new Error('STK Push failed')
      setTracking(CheckoutRequestID)
      showToast('Approve on phone…')
    } catch (err) {
      showToast('Error: ' + err.message)
      setStatus('failed')
      setFail(err.message)
    }
  }

  // poll for STK result → post order
  useEffect(() => {
    if (!tracking || method !== 'mpesa') return
    const iv = setInterval(async () => {
      const res = await fetch(`/api/orders/${tracking}`, { cache: 'no-store' })
      if (res.ok) {
        const { status: s, failedReason } = await res.json()
        if (s === 'paid' || s === 'failed') {
          clearInterval(iv)
          setStatus(s)
          if (s === 'paid') {
            try {
              const payload = await postOrder(depositAmount)
              setDone({ ...payload, tracking })
            } catch (e) {
              showToast(e.message)
            }
          } else {
            setFail(failedReason)
          }
        }
      }
    }, 2000)
    return () => clearInterval(iv)
  }, [tracking, method])

  // card flow success
  const onCardSuccess = async pi => {
    showToast('Card payment succeeded!')
    try {
      setTracking(pi.id)
      const payload = await postOrder(depositAmount)
      setDone({ ...payload, tracking: pi.id })
      setStatus('paid')
    } catch (err) {
      showToast(err.message)
      setStatus('failed')
      setFail(err.message)
    }
  }

  // UI states...
  if (tracking && status === 'pending') {
    return (
      <div className="container py-4">
        <Head><title>Waiting for Payment… • EfarmerKE</title></Head>
        <h2>Waiting for payment…</h2>
        <p>Please approve on your phone.</p>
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

  // Main checkout form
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
            {/* Payment method toggle */}
            <div className="mb-4">
              <label className="me-3">
                <input
                  type="radio"
                  checked={method === 'mpesa'}
                  onChange={() => setMethod('mpesa')}
                /> M‑Pesa
              </label>
              <label className="ms-3">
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
              <div className="row g-3">
                {/* Name & Phone */}
                <div className="col-md-6">
                  <label>Full Name</label>
                  <input
                    name="customerName"
                    className="form-control"
                    required
                    value={form.customerName}
                    onChange={handleChange}
                  />
                </div>
                <div className="col-md-6">
                  <label>Phone Number</label>
                  <input
                    name="phone"
                    type="tel"
                    className="form-control"
                    required
                    placeholder="07xxxxxxxx or 2547xxxxxxxxx"
                    value={form.phone}
                    onChange={handleChange}
                  />
                </div>
                {/* County → Constituency → Ward → Town */}
                <div className="col-md-3">
                  <label>County</label>
                  <select
                    name="county"
                    className="form-select"
                    required
                    value={form.county}
                    onChange={handleChange}
                  >
                    <option value="">-- Select County --</option>
                    {counties.map(cn => (
                      <option key={cn} value={cn}>{cn}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-3">
                  <label>Constituency</label>
                  <select
                    name="constituency"
                    className="form-select"
                    required
                    disabled={!constituencies.length}
                    value={form.constituency}
                    onChange={handleChange}
                  >
                    <option value="">-- Select Constituency --</option>
                    {constituencies.map(cs => (
                      <option key={cs} value={cs}>{cs}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-3">
                  <label>Ward</label>
                  <select
                    name="ward"
                    className="form-select"
                    required
                    disabled={!wards.length}
                    value={form.ward}
                    onChange={handleChange}
                  >
                    <option value="">-- Select Ward --</option>
                    {wards.map(wd => (
                      <option key={wd} value={wd}>{wd}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-3">
                  <label>Town / Center</label>
                  <input
                    name="town"
                    className="form-control"
                    required
                    placeholder="e.g. Nyahururu"
                    value={form.town}
                    onChange={handleChange}
                  />
                </div>
              </div>

              {method === 'mpesa' && (
                <button type="submit" className="btn btn-success mt-4">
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
