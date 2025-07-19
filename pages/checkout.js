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
import 'bootstrap/dist/css/bootstrap.min.css'

// initialize with your publishable key
const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PK)

function StripeCardForm({onSuccess, onError, amount}) {
  const stripe = useStripe()
  const elements = useElements()
  const [processing, setProcessing] = useState(false)

  const handleCardPayment = async e => {
    e.preventDefault()
    if (!stripe || !elements) return
    setProcessing(true)

    // 1) create a PaymentIntent on your backend
    const { clientSecret } = await fetch('/api/pay/stripe/create-payment-intent', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ amount })
    }).then(r => r.json())

    // 2) confirm card payment
    const { error, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
      payment_method: { card: elements.getElement(CardElement) }
    })

    if (error) {
      onError(error.message)
    } else if (paymentIntent.status === 'succeeded') {
      onSuccess(paymentIntent)
    }
    setProcessing(false)
  }

  return (
    <form onSubmit={handleCardPayment} className="mb-4">
      <div className="mb-3">
        <CardElement options={{ style: { base: { fontSize: '16px' } } }} />
      </div>
      <button type="submit" className="btn btn-primary" disabled={!stripe || processing}>
        {processing ? 'Processing…' : `Pay KSH ${amount.toLocaleString()} with Card`}
      </button>
    </form>
  )
}

export default function Checkout() {
  const { user } = useContext(AuthContext)
  const [cart, setCart] = useState([])
  const [orders, setOrders] = useState([])
  const [formData, setFormData] = useState({
    customerName: '',
    phone: '',
    address: ''
  })

  const [paymentMethod, setPaymentMethod] = useState('mpesa')
  const [processing, setProcessing] = useState(false)
  const [tracking, setTracking] = useState(null)
  const [orderStatus, setStatus] = useState(null)    // 'pending' | 'paid' | 'failed'
  const [failReason, setFailReason] = useState('')
  const [toast, setToast] = useState('')
  const [completedOrder, setCompletedOrder] = useState(null)

  const CART_KEY   = 'efarmerke_cart'
  const ORDERS_KEY = 'efarmerke_orders'
  const router     = useRouter()

  // load cart & orders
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

  const handleMpesaSubmit = async e => {
    e.preventDefault()
    if (!user) {
      showToast('Please sign in to place an order.')
      return
    }

    setProcessing(true)
    showToast('Initiating 50% deposit M‑Pesa payment…')

    try {
      const resp = await initiateMpesaPayment(formData.phone, depositAmount)
      const { CheckoutRequestID, ResponseCode } = resp

      if (ResponseCode === '0') {
        showToast('Approve payment on your phone…')

        const order = {
          user:      user.id,
          ...formData,
          tracking:  CheckoutRequestID,
          cart,
          placedAt:  new Date().toISOString(),
          status:    'pending',
          total,
          paid:      depositAmount,
          balance:   total - depositAmount
        }

        // persist locally
        const updated = [...orders, order]
        localStorage.setItem(ORDERS_KEY, JSON.stringify(updated))
        localStorage.setItem(CART_KEY, JSON.stringify([]))
        setOrders(updated)
        setCart([])

        // persist server‑side
        await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(order)
        })

        setCompletedOrder(order)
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

  // Poll for M‑Pesa status updates
  useEffect(() => {
    if (!tracking || paymentMethod !== 'mpesa') return

    const start = Date.now()
    const iv = setInterval(async () => {
      if (Date.now() - start > 30_000) {
        clearInterval(iv)
        setStatus('failed')
        setFailReason('Payment timed out (no confirmation received).')
        return
      }
      try {
        const res = await fetch(`/api/orders/${tracking}`, { cache: 'no-store' })
        if (!res.ok) throw new Error('Order lookup failed')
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
  }, [tracking, paymentMethod])

  // — Pending —
  if (tracking && orderStatus === 'pending') {
    return (
      <div className="container py-4">
        <Head><title>Waiting for Payment… • EfarmerKE</title></Head>
        <h2>Waiting for payment…</h2>
        <p>Please approve the STK prompt on your phone.</p>
        <p>Your tracking code: <strong>{tracking}</strong></p>
      </div>
    )
  }

  // — Success —
  if (orderStatus === 'paid' && completedOrder) {
    return (
      <div className="container py-4">
        <Head><title>Thank You • EfarmerKE</title></Head>
        <h2>Thank you, {completedOrder.customerName}!</h2>
        <p>Your 50% deposit of KSH {completedOrder.paid.toLocaleString()} was successful.</p>
        <p><strong>Tracking Code:</strong> {completedOrder.tracking}</p>
        <p className="text-success">
          Remaining balance of KSH {completedOrder.balance.toLocaleString()} will be paid on delivery.
        </p>
        <button className="btn btn-success mt-3" onClick={() => router.push('/products')}>
          Back to Goats
        </button>
      </div>
    )
  }

  // — Failure —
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

  // — Default Form & Summary —
  return (
    <>
      <Head>
        <title>Checkout • EfarmerKE</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <div className="container py-4">
        <Link href="/products"><a className="btn btn-success mb-4">← Browse Goats</a></Link>

        <h2 className="mb-4">Checkout</h2>
        {cart.length === 0 && <p>Your cart is empty.</p>}
        {cart.length > 0 && (
          <>
            <div className="mb-4">
              <label className="me-3"><input
                type="radio"
                name="method"
                value="mpesa"
                checked={paymentMethod==='mpesa'}
                onChange={()=>setPaymentMethod('mpesa')}
              /> M‑Pesa</label>
              <label><input
                type="radio"
                name="method"
                value="card"
                checked={paymentMethod==='card'}
                onChange={()=>setPaymentMethod('card')}
              /> Credit/Debit Card</label>
            </div>

            {/* Always show customer form for M‑Pesa */}
            {paymentMethod === 'mpesa' && (
              <form onSubmit={handleMpesaSubmit} className="mb-4">
                <p className="alert alert-info">
                  You’re paying a <strong>50% deposit</strong> now. Remaining KSH {depositAmount.toLocaleString()} due on delivery.
                </p>

                <table className="table mb-4">
                  <thead><tr>
                    <th></th><th>Item</th><th>Unit Price</th><th>Qty</th><th>Subtotal</th>
                  </tr></thead>
                  <tbody>
                    {cart.map(i => (
                      <tr key={i.id}>
                        <td><img src={i.image} alt={i.name} width={50} height={50} className="rounded" /></td>
                        <td>{i.name}</td>
                        <td>KSH {i.price.toLocaleString()}</td>
                        <td>{i.quantity}</td>
                        <td>KSH {(i.price*i.quantity).toLocaleString()}</td>
                      </tr>
                    ))}
                    <tr>
                      <td colSpan={4} className="text-end fw-bold">Total:</td>
                      <td className="fw-bold">KSH {total.toLocaleString()}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="mb-3">
                  <label className="form-label">Full Name</label>
                  <input
                    name="customerName"
                    className="form-control"
                    required
                    value={formData.customerName}
                    onChange={handleChange}
                    disabled={processing}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label">Phone Number</label>
                  <input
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
                  <label className="form-label">Delivery Address</label>
                  <textarea
                    name="address"
                    className="form-control"
                    rows={2}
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
            )}

            {/* Stripe Elements for Card */}
            {paymentMethod === 'card' && (
              <Elements stripe={stripePromise}>
                <StripeCardForm
                  amount={depositAmount * 100}       // in cents/kobo
                  onSuccess={pi => router.push('/thank-you')}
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
