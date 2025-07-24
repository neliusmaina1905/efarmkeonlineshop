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

// import your location hierarchy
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

  const [cart, setCart]     = useState([])
  const [total, setTotal]   = useState(0)
  const depositAmount       = Math.round(total * 0.5)

  // form fields
  const [formData, setForm] = useState({
    customerName:  '',
    phone:         '',
    county:        '',
    constituency:  '',
    ward:          '',
    town:          ''
  })
  const handleChange = e =>
    setForm(fd => ({ ...fd, [e.target.name]: e.target.value }))

  // for dropdowns
  const [constituencies, setConstituencies] = useState([])
  const [wards, setWards]                   = useState([])

  // payment state
  const [method, setMethod]       = useState('mpesa')
  const [tracking, setTracking]   = useState(null)
  const [status, setStatus]       = useState(null)  // 'pending' | 'paid' | 'failed'
  const [failReason, setFail]     = useState('')
  const [completedOrder, setDone] = useState(null)
  const [toast, setToast]         = useState('')

  const showToast = msg => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // load cart & total
  useEffect(() => {
    if (typeof window === 'undefined') return
    setCart(JSON.parse(localStorage.getItem('efarmerke_cart') || '[]'))
    const stored = parseInt(localStorage.getItem('efarmerke_grandTotal') || '0', 10)
    setTotal(isNaN(stored) ? 0 : stored)
  }, [])

  // when county changes → populate constituencies
  useEffect(() => {
    const countyObj = LOCATIONS.find(c => c.name === formData.county)
    if (countyObj) {
      setConstituencies(countyObj.constituencies)
    } else {
      setConstituencies([])
    }
    // reset downstream fields
    setForm(fd => ({ ...fd, constituency: '', ward: '' }))
    setWards([])
  }, [formData.county])

  // when constituency changes → populate wards
  useEffect(() => {
    const consObj = constituencies.find(c => c.name === formData.constituency)
    if (consObj) {
      setWards(consObj.wards)
    } else {
      setWards([])
    }
    setForm(fd => ({ ...fd, ward: '' }))
  }, [formData.constituency, constituencies])

  // build the address string
  const getAddressString = () =>
    `${formData.county}, ${formData.constituency}, ${formData.ward}, ${formData.town}`

  // helper to POST order + decrement inventory
  const postOrder = async paidAmount => {
    const addressString = getAddressString()
    const payload = {
      user:         user.id,
      customerName: formData.customerName,
      phone:        formData.phone,
      address:      addressString,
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
      body: JSON.stringify(payload)
    })
    if (!res.ok) throw new Error('Order creation failed')

    // decrement stock
    await Promise.all(cart.map(item =>
      fetch('/api/products/update-quantity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, decrementBy: item.quantity })
      })
    ))

    localStorage.removeItem('efarmerke_cart')
    return payload
  }

  // M‑Pesa STK push
  async function handleMpesa(e) {
    e.preventDefault()
    if (!user) return showToast('Please sign in to place an order.')
    setStatus('pending')
    showToast('Initiating M‑Pesa payment…')
    try {
      const resp = await fetch('/api/pay/mpesa/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: formData.phone, amount: depositAmount })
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

  // poll M‑Pesa result, then post order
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
            try {
              const payload = await postOrder(data.paid)
              setDone({ ...payload, tracking })
            } catch (e) {
              showToast(e.message)
            }
          } else {
            setFail(data.failedReason)
          }
        }
      }
    }, 2000)
    return () => clearInterval(iv)
  }, [tracking, method])

  // card success
  const onCardSuccess = async pi => {
    showToast('Card payment succeeded!')
    try {
      const payload = await postOrder(depositAmount)
      setDone({ ...payload, tracking: pi.id })
      setStatus('paid')
    } catch (err) {
      showToast(err.message)
      setStatus('failed')
      setFail(err.message)
    }
  }

  // render states…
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

  // main form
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
                <div className="col-md-6">
                  <label>Full Name</label>
                  <input
                    name="customerName"
                    className="form-control"
                    required
                    value={formData.customerName}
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
                    value={formData.phone}
                    onChange={handleChange}
                  />
                </div>
                <div className="col-md-3">
                  <label>County</label>
                  <select
                    name="county"
                    className="form-select"
                    required
                    value={formData.county}
                    onChange={handleChange}
                  >
                    <option value="">-- Select County --</option>
                    {LOCATIONS.map(c => (
                      <option key={c.name} value={c.name}>{c.name}</option>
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
                    value={formData.constituency}
                    onChange={handleChange}
                  >
                    <option value="">-- Select Constituency --</option>
                    {constituencies.map(c => (
                      <option key={c.name} value={c.name}>{c.name}</option>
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
                    value={formData.ward}
                    onChange={handleChange}
                  >
                    <option value="">-- Select Ward --</option>
                    {wards.map(w => (
                      <option key={w} value={w}>{w}</option>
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
                    value={formData.town}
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
