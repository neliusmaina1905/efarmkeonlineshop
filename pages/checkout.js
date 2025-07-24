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
import locations from '../data/locations.json'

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
      const { clientSecret } = await fetch(
        '/api/pay/stripe/create-payment-intent',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount })
        }
      ).then(r => r.json())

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

  const [cart, setCart] = useState([])
  const [total, setTotal] = useState(0)

  useEffect(() => {
    if (typeof window === 'undefined') return
    setCart(JSON.parse(localStorage.getItem('efarmerke_cart') || '[]'))
    const stored = parseInt(
      localStorage.getItem('efarmerke_grandTotal') || '0',
      10
    )
    setTotal(isNaN(stored) ? 0 : stored)
  }, [])

  const depositAmount = Math.round(total * 0.5)

  // formData now holds four address parts
  const [formData, setForm] = useState({
    customerName: '',
    phone: '',
    county: '',
    constituency: '',
    ward: '',
    town: ''
  })

  // dropdown options
  const [constituencies, setConstituencies] = useState([])
  const [wards, setWards]                   = useState([])
  const [towns, setTowns]                   = useState([])

  const handleChange = e =>
    setForm(fd => ({ ...fd, [e.target.name]: e.target.value }))

  // cascade: when county changes → load its constituencies
  useEffect(() => {
    const c = locations.find(l => l.county === formData.county)
    setConstituencies(c?.constituencies.map(x => x.name) || [])
    // reset downstream
    setForm(fd => ({
      ...fd,
      constituency: '',
      ward: '',
      town: ''
    }))
    setWards([])
    setTowns([])
  }, [formData.county])

  // when constituency changes → load its wards
  useEffect(() => {
    const c = locations.find(l => l.county === formData.county)
    const cons = c?.constituencies.find(
      x => x.name === formData.constituency
    )
    setWards(cons?.wards.map(x => x.name) || [])
    setForm(fd => ({ ...fd, ward: '', town: '' }))
    setTowns([])
  }, [formData.constituency])

  // when ward changes → load its towns
  useEffect(() => {
    const c = locations.find(l => l.county === formData.county)
    const cons = c?.constituencies.find(
      x => x.name === formData.constituency
    )
    const w = cons?.wards.find(x => x.name === formData.ward)
    setTowns(w?.towns || [])
    setForm(fd => ({ ...fd, town: '' }))
  }, [formData.ward])

  // --- all the existing postOrder, handleMpesa, polling & onCardSuccess logic stays identical ---
  const showToast = msg => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }
  const [method, setMethod]       = useState('mpesa')
  const [tracking, setTracking]   = useState(null)
  const [status, setStatus]       = useState(null)
  const [failReason, setFail]     = useState('')
  const [completedOrder, setDone] = useState(null)
  const [toast, setToast]         = useState('')

  const postOrder = async paidAmount => {
    const transportFee = Number(
      localStorage.getItem('efarmerke_transport') || '0'
    )
    const balance = total - paidAmount
    const payload = {
      user:         user.id,
      customerName: formData.customerName,
      phone:        formData.phone,
      // now send structured address pieces:
      county:       formData.county,
      constituency: formData.constituency,
      ward:         formData.ward,
      town:         formData.town,
      transportFee,
      items:        cart,
      total,
      paid:         paidAmount,
      balance
    }
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body:   JSON.stringify(payload)
    })
    if (!res.ok) throw new Error('Order creation failed')
    // decrement inventory
    await Promise.all(
      cart.map(item =>
        fetch('/api/products/update-quantity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id:          item.id,
            decrementBy: item.quantity
          })
        })
      )
    )
    localStorage.removeItem('efarmerke_cart')
    return payload
  }

  // … (Mpesa & card flows left unchanged) …

  // — UI —
  if (tracking && status === 'pending') {
    return (
      <div className="container py-4">
        <Head>
          <title>Waiting for Payment… • EfarmerKE</title>
        </Head>
        <h2>Waiting for payment…</h2>
        <p>Please approve the prompt on your phone.</p>
      </div>
    )
  }
  if (status === 'paid' && completedOrder) {
    return (
      <div className="container py-4">
        <Head>
          <title>Thank You • EfarmerKE</title>
        </Head>
        <h2>Thank you, {completedOrder.customerName}!</h2>
        <p>
          Your 50% deposit of KSH{' '}
          {completedOrder.paid.toLocaleString()} was successful.
        </p>
        <p className="text-success">
          Remaining KSH {completedOrder.balance.toLocaleString()} due on delivery.
        </p>
        <button
          className="btn btn-success"
          onClick={() => router.push('/products')}
        >
          Back to Goats
        </button>
      </div>
    )
  }
  if (status === 'failed') {
    return (
      <div className="container py-4">
        <Head>
          <title>Payment Failed • EfarmerKE</title>
        </Head>
        <h2>Payment Failed</h2>
        <p>{failReason}</p>
        <button className="btn btn-primary" onClick={() => setStatus(null)}>
          Try Again
        </button>
      </div>
    )
  }

  return (
    <>
      <Head>
        <title>Checkout • EfarmerKE</title>
      </Head>
      <div className="container py-4">
        <Link href="/products">
          <a className="btn btn-success mb-4">← Browse Goats</a>
        </Link>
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
                />{' '}
                M‑Pesa
              </label>
              <label>
                <input
                  type="radio"
                  checked={method === 'card'}
                  onChange={() => setMethod('card')}
                />{' '}
                Credit/Debit Card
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

              {/* NEW: cascading dropdowns */}
              <div className="mb-3">
                <label>County</label>
                <select
                  name="county"
                  className="form-select"
                  required
                  value={formData.county}
                  onChange={handleChange}
                >
                  <option value="">— Select County —</option>
                  {locations.map(l => (
                    <option key={l.county} value={l.county}>
                      {l.county}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mb-3">
                <label>Constituency</label>
                <select
                  name="constituency"
                  className="form-select"
                  required
                  value={formData.constituency}
                  onChange={handleChange}
                  disabled={!constituencies.length}
                >
                  <option value="">— Select Constituency —</option>
                  {constituencies.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mb-3">
                <label>Ward</label>
                <select
                  name="ward"
                  className="form-select"
                  required
                  value={formData.ward}
                  onChange={handleChange}
                  disabled={!wards.length}
                >
                  <option value="">— Select Ward —</option>
                  {wards.map(w => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mb-3">
                <label>Nearby Town/Center</label>
                <select
                  name="town"
                  className="form-select"
                  required
                  value={formData.town}
                  onChange={handleChange}
                  disabled={!towns.length}
                >
                  <option value="">— Select Town/Center —</option>
                  {towns.map(t => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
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
