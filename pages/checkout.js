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
  const stripe   = useStripe()
  const elements = useElements()
  const [busy, setBusy] = useState(false)

  const handleCardPay = async e => {
    e.preventDefault()
    if (!stripe || !elements) return
    setBusy(true)

    try {
      // 1) create a PaymentIntent on your backend
      const { clientSecret } = await fetch(
        '/api/pay/stripe/create-payment-intent',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount })
        }
      ).then(r => r.json())

      // 2) confirm with the card data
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
  const { user }   = useContext(AuthContext)
  const router     = useRouter()

  // load cart + logistics from localStorage
  const [cart, setCart]             = useState([])
  const [county, setCounty]         = useState('')
  const [transportCost, setTransportCost] = useState(0)

  useEffect(() => {
    if (typeof window === 'undefined') return
    setCart(JSON.parse(localStorage.getItem('efarmerke_cart') || '[]'))
    setCounty(localStorage.getItem('efarmerke_county') || '')
    setTransportCost(
      Number(localStorage.getItem('efarmerke_transport') || '0')
    )
  }, [])

  // compute totals
  const itemsTotal   = cart.reduce((sum, i) => sum + i.price * i.quantity, 0)
  const grandTotal   = itemsTotal + transportCost
  const depositAmount = Math.round(grandTotal * 0.5)

  // common form data
  const [formData, setForm] = useState({
    customerName: '',
    phone: '',
    address: ''
  })
  const handleChange = e =>
    setForm(fd => ({ ...fd, [e.target.name]: e.target.value }))

  // payment method toggle
  const [method, setMethod] = useState('mpesa')

  // MPESA state
  const [tracking, setTracking]   = useState(null)
  const [status, setStatus]       = useState(null)  // pending | paid | failed
  const [failReason, setFail]     = useState('')
  const [completedOrder, setDone] = useState(null)
  const [toast, setToast]         = useState('')

  const showToast = msg => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // kick off MPESA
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
        body: JSON.stringify({ phone: formData.phone, amount: depositAmount })
      })
      if (!resp.ok) throw new Error('Initiation failed')
      const { CheckoutRequestID, ResponseCode } = await resp.json()
      if (ResponseCode !== '0') throw new Error('STK Push failed')

      showToast('Approve on phone…')
      // build & save order
      const order = {
        user:        user.id,
        ...formData,
        tracking:    CheckoutRequestID,
        cart,
        county,
        transport:   transportCost,
        placedAt:    new Date().toISOString(),
        status:      'pending',
        total:       grandTotal,
        paid:        depositAmount,
        balance:     grandTotal - depositAmount
      }
      // persist locally & server
      localStorage.setItem(
        'efarmerke_orders',
        JSON.stringify([
          ...JSON.parse(localStorage.getItem('efarmerke_orders')||'[]'),
          order
        ])
      )
      localStorage.removeItem('efarmerke_cart')
      await fetch('/api/orders', {
        method: 'POST',
        headers:{ 'Content-Type':'application/json' },
        body: JSON.stringify(order)
      })
      setDone(order)
      setTracking(CheckoutRequestID)
    } catch (err) {
      showToast('Error: ' + err.message)
      setStatus('failed')
      setFail(err.message)
    }
  }

  // poll MPESA result
  useEffect(() => {
    if (!tracking || method !== 'mpesa') return
    const iv = setInterval(async () => {
      const res = await fetch(`/api/orders/${tracking}`, { cache: 'no-store' })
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

  // card success handler
  const onCardSuccess = async pi => {
    showToast('Card payment succeeded!')
    const order = {
      user:        user.id,
      ...formData,
      tracking:    pi.id,
      cart,
      county,
      transport:   transportCost,
      placedAt:    new Date().toISOString(),
      status:      'paid',
      total:       grandTotal,
      paid:        depositAmount,
      balance:     grandTotal - depositAmount
    }
    await fetch('/api/orders', {
      method: 'POST',
      headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify(order)
    })
    setDone(order)
    setStatus('paid')
  }

  // === Render ===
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
        <button className="btn btn-primary" onClick={() => setStatus(null)}>
          Try Again
        </button>
      </div>
    )
  }

  return (
    <>
      <Head><title>Checkout • EfarmerKE</title></Head>
      <div className="container py-4">
        <Link href="/products">
          <a className="btn btn-success mb-4">← Browse Goats</a>
        </Link>
        <h2>Checkout</h2>
        {cart.length === 0
          ? <p>Your cart is empty.</p>
          : (
            <>
              <p className="mb-3">
                <strong>County:</strong> {county} | 
                <strong>Transport:</strong> KSH {transportCost.toLocaleString()}
              </p>

              {/* payment method picker */}
              <div className="mb-4">
                <label className="me-3">
                  <input
                    type="radio"
                    checked={method==='mpesa'}
                    onChange={()=>setMethod('mpesa')} /> M‑Pesa
                </label>
                <label>
                  <input
                    type="radio"
                    checked={method==='card'}
                    onChange={()=>setMethod('card')} /> Credit/Debit Card
                </label>
              </div>

              {/* contact & address form */}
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
                    onChange={handleChange} />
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
                    onChange={handleChange} />
                </div>
                <div className="mb-3">
                  <label>Delivery Address</label>
                  <textarea
                    name="address"
                    className="form-control"
                    rows={2}
                    required
                    value={formData.address}
                    onChange={handleChange} />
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
                    onError={msg=>showToast(msg)}
                  />
                </Elements>
              )}
            </>
          )}
      </div>

      {toast && (
        <div className="position-fixed bottom-0 end-0 p-3" style={{zIndex:2000}}>
          <div className="toast show">{toast}</div>
        </div>
      )}
    </>
  )
}
