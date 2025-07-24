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
      // 1) Create PaymentIntent
      const { clientSecret } = await fetch(
        '/api/pay/stripe/create-payment-intent',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount })
        }
      ).then(r => r.json())

      // 2) Confirm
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

  // CART + TOTAL
  const [cart, setCart]   = useState([])
  const [total, setTotal] = useState(0)

  // ADDRESS FIELDS
  const [form, setForm] = useState({
    customerName: '',
    phone: '',
    county: '',
    constituency: '',
    ward: '',
    town: ''
  })
  const handleChange = e =>
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))

  // CASCADE LISTS
  const [counties, setCounties]         = useState([])
  const [constituencies, setConstituencies] = useState([])
  const [wards, setWards]               = useState([])

  // PAYMENT / FLOW STATE
  const [method, setMethod]     = useState('mpesa')
  const [tracking, setTracking] = useState(null)
  const [status, setStatus]     = useState(null)  // 'pending' | 'paid' | 'failed'
  const [failReason, setFail]   = useState('')
  const [completedOrder, setDone] = useState(null)
  const [toast, setToast]       = useState('')

  const depositAmount = Math.round(total * 0.5)

  const showToast = msg => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // INITIAL LOAD: cart, total, counties
  useEffect(() => {
    if (typeof window === 'undefined') return
    setCart(JSON.parse(localStorage.getItem('efarmerke_cart') || '[]'))
    const stored = parseInt(localStorage.getItem('efarmerke_grandTotal') || '0', 10)
    setTotal(isNaN(stored) ? 0 : stored)
    setCounties(Object.keys(locations))
  }, [])

  // COUNTY → load constituencies
  useEffect(() => {
    if (form.county) {
      setConstituencies(Object.keys(locations[form.county]))
      setForm(f => ({ ...f, constituency: '', ward: '', town: '' }))
      setWards([])
    } else {
      setConstituencies([])
      setWards([])
    }
  }, [form.county])

  // CONSTITUENCY → load wards
  useEffect(() => {
    if (form.county && form.constituency) {
      setWards(locations[form.county][form.constituency])
      setForm(f => ({ ...f, ward: '', town: '' }))
    } else {
      setWards([])
    }
  }, [form.constituency])

  // M‑PESA FLOW: initiate & create pending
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: form.phone,
          amount: depositAmount
        })
      })
      if (!resp.ok) throw new Error('Initiation failed')
      const { CheckoutRequestID, ResponseCode } = await resp.json()
      if (ResponseCode !== '0') throw new Error('STK Push failed')

      // 1️⃣ create a pending order record
      await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user:         user.id,
          customerName: form.customerName,
          phone:        form.phone,
          county:       form.county,
          constituency: form.constituency,
          ward:         form.ward,
          town:         form.town,
          cart,
          total,
          paid:    0,
          balance: total,
          tracking: CheckoutRequestID,
          status:   'pending',
          placedAt: new Date().toISOString()
        })
      })

      showToast('Approve on phone…')
      setTracking(CheckoutRequestID)
    } catch (err) {
      showToast('Error: ' + err.message)
      setStatus('failed')
      setFail(err.message)
    }
  }

  // POLL for STK result → PATCH to paid + decrement
  useEffect(() => {
    if (!tracking || method !== 'mpesa') return
    const iv = setInterval(async () => {
      const res = await fetch(`/api/orders/${tracking}`, { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        if (data.status === 'paid' || data.status === 'failed') {
          clearInterval(iv)
          setStatus(data.status)

          if (data.status === 'paid') {
            // 2️⃣ mark record paid
            await fetch(`/api/orders/${tracking}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                status: 'paid',
                paid:   data.paid
              })
            })

            // 3️⃣ decrement inventory & clear cart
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

            // show thank you
            setDone({
              customerName: form.customerName,
              paid:         data.paid,
              balance:      total - data.paid
            })
          } else {
            setFail(data.failedReason)
          }
        }
      }
    }, 2000)
    return () => clearInterval(iv)
  }, [tracking, method])

  // CARD FLOW → reuse StripeCardForm + no pending needed
  const onCardSuccess = async pi => {
    showToast('Card payment succeeded!')
    // create fully‑paid order in one go
    const address = `${form.town}, ${form.ward}, ${form.constituency}, ${form.county}`
    const payload = {
      user:         user.id,
      customerName: form.customerName,
      phone:        form.phone,
      address,
      cart,
      total,
      paid:    depositAmount,
      balance: total - depositAmount,
      tracking: pi.id,
      status:   'paid',
      placedAt: new Date().toISOString()
    }
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    if (!res.ok) {
      showToast('Order creation failed')
      setStatus('failed')
      return
    }
    // decrement & clear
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
    setDone(payload)
    setStatus('paid')
  }

  // === RENDER STATES ===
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
          Remaining KSH {completedOrder.balance.toLocaleString()} due on
          delivery.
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

  // === MAIN FORM ===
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
            {/* Payment Method */}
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

            {/* Form */}
            <form
              className="mb-4"
              onSubmit={method === 'mpesa' ? handleMpesa : e => e.preventDefault()}
            >
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label">Full Name</label>
                  <input
                    name="customerName"
                    className="form-control"
                    required
                    value={form.customerName}
                    onChange={handleChange}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Phone Number</label>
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
              </div>

              {/* Delivery Address */}
              <fieldset className="border p-3 my-3">
                <legend className="float-none w-auto px-2">
                  Delivery Address
                </legend>
                <div className="row g-3">
                  <div className="col-md-3">
                    <label className="form-label">County</label>
                    <select
                      name="county"
                      className="form-select"
                      required
                      value={form.county}
                      onChange={handleChange}
                    >
                      <option value="">-- Select County --</option>
                      {counties.map(c => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label">Constituency</label>
                    <select
                      name="constituency"
                      className="form-select"
                      required
                      disabled={!constituencies.length}
                      value={form.constituency}
                      onChange={handleChange}
                    >
                      <option value="">-- Select Constituency --</option>
                      {constituencies.map(c => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label">Ward</label>
                    <select
                      name="ward"
                      className="form-select"
                      required
                      disabled={!wards.length}
                      value={form.ward}
                      onChange={handleChange}
                    >
                      <option value="">-- Select Ward --</option>
                      {wards.map(w => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label">Town / Center</label>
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
              </fieldset>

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
