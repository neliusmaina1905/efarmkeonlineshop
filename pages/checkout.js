// pages/checkout.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useContext, useMemo } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../context/AuthContext'
import { loadStripe } from '@stripe/stripe-js'
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js'
import locations from '../data/locations.json'

// Only load Stripe when a key is present
const STRIPE_PK = process.env.NEXT_PUBLIC_STRIPE_PK
const stripePromise = STRIPE_PK ? loadStripe(STRIPE_PK) : null

// Persisted county key (same used on product page)
const COUNTY_KEY = 'efarmerke_auction_county'
const CART_KEY = 'efarmerke_cart'
const GRAND_TOTAL_KEY = 'efarmerke_grandTotal'

// ✅ Persist pending order so refresh doesn’t break “Waiting…”
const PENDING_ORDER_KEY = 'efarmerke_pending_order'

function StripeCardForm({ amount, label, onSuccess, onError }) {
  const stripe = useStripe()
  const elements = useElements()
  const [busy, setBusy] = useState(false)

  const handleCardPay = async (e) => {
    e.preventDefault()
    if (!stripe || !elements) return
    setBusy(true)

    try {
      // 1) Create PaymentIntent
      const resp = await fetch('/api/pay/stripe/create-payment-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }), // amount in cents
      })
      if (!resp.ok) throw new Error('Failed to create payment')

      const { clientSecret, error: serverError } = await resp.json()
      if (serverError) throw new Error(serverError)

      // 2) Confirm with Stripe
      const { error, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
        payment_method: { card: elements.getElement(CardElement) },
      })

      if (error) {
        onError(error.message || 'Card payment failed')
      } else if (paymentIntent?.status === 'succeeded') {
        onSuccess(paymentIntent)
      } else {
        onError('Card payment not completed')
      }
    } catch (err) {
      onError(err.message || 'Unexpected error during payment')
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
        {busy ? 'Processing…' : label}
      </button>
    </form>
  )
}

export default function Checkout() {
  const { user } = useContext(AuthContext)
  const router = useRouter()

  // cart & total
  const [cart, setCart] = useState([])
  const [total, setTotal] = useState(0)

  // form fields
  const [form, setForm] = useState({
    customerName: '',
    phone: '',
    county: '',
    constituency: '',
    ward: '',
    town: '',
  })

  // cascade lists
  const [counties, setCounties] = useState([])
  const [constituencies, setConstituencies] = useState([])
  const [wards, setWards] = useState([])

  // lock county if prefilled
  const [lockedCounty, setLockedCounty] = useState(false)

  // payment state
  const [method, setMethod] = useState('mpesa') // 'mpesa' | 'card'
  const [tracking, setTracking] = useState(null)

  // ✅ NEW: stable identifier for polling
  const [orderId, setOrderId] = useState(null)

  const [status, setStatus] = useState(null) // 'pending' | 'paid' | 'partial' | 'failed'
  const [failReason, setFail] = useState('')
  const [completedOrder, setDone] = useState(null)
  const [toast, setToast] = useState('')

  // Detect auction cart (any item from auctions)
  const isAuctionCart = useMemo(() => cart.some((i) => i.source === 'auction'), [cart])

  // Card is allowed only for regular carts AND when Stripe key exists
  const hasStripe = !!STRIPE_PK && !!stripePromise
  const canUseCard = !isAuctionCart && hasStripe

  // Amount logic:
  // - Auction carts: pay 100% now
  // - Regular carts: pay 50% deposit now
  const numericTotal = Number.isFinite(Number(total)) ? Number(total) : 0
  const depositAmount = useMemo(
    () => (isAuctionCart ? numericTotal : Math.round(numericTotal * 0.5)),
    [isAuctionCart, numericTotal],
  )

  const payNowLabel = isAuctionCart
    ? `Pay Full Amount (KSH ${depositAmount.toLocaleString()})`
    : `Pay 50% Deposit (KSH ${depositAmount.toLocaleString()})`

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // Load cart + locations & prefill county
  useEffect(() => {
    if (typeof window === 'undefined') return

    const initialCart = JSON.parse(localStorage.getItem(CART_KEY) || '[]')
    setCart(initialCart)

    const storedTotal = Number(localStorage.getItem(GRAND_TOTAL_KEY) || '0')
    setTotal(Number.isFinite(storedTotal) ? storedTotal : 0)

    const allCounties = Object.keys(locations)
    setCounties(allCounties)

    const savedCounty =
      localStorage.getItem(COUNTY_KEY) ||
      initialCart.find((i) => i.auctionCounty)?.auctionCounty ||
      initialCart.find((i) => i.transportMeta?.county)?.transportMeta?.county ||
      ''

    if (savedCounty && allCounties.includes(savedCounty)) {
      setForm((f) => ({ ...f, county: savedCounty }))
      setLockedCounty(true)
    }
  }, [])

  // ✅ Restore pending order after refresh
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (orderId) return

    const saved = sessionStorage.getItem(PENDING_ORDER_KEY)
    if (saved) {
      setOrderId(saved)
      setStatus('pending')
    }
  }, [orderId])

  // If card becomes unavailable, force back to mpesa
  useEffect(() => {
    if (!canUseCard && method === 'card') {
      setMethod('mpesa')
    }
  }, [canUseCard, method])

  // county → constituencies
  useEffect(() => {
    if (form.county) {
      setConstituencies(Object.keys(locations[form.county] || {}))
      setForm((f) => ({ ...f, constituency: '', ward: '', town: '' }))
      setWards([])
    } else {
      setConstituencies([])
      setWards([])
    }
  }, [form.county])

  // constituency → wards
  useEffect(() => {
    if (form.county && form.constituency) {
      setWards(locations[form.county][form.constituency] || [])
      setForm((f) => ({ ...f, ward: '', town: '' }))
    } else {
      setWards([])
    }
  }, [form.constituency, form.county])

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((f) => ({ ...f, [name]: value }))
  }

  // Helper: decrement inventory for all cart items (kept for card flow)
  async function decrementInventory(currentCart) {
    const tasks = currentCart.map((item) =>
      fetch(`/api/products/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decrementBy: Number(item.quantity || 0),
        }),
      }),
    )
    await Promise.all(tasks)
  }

  // Helper: clear cart storage
  function clearCartStorage() {
    if (typeof window === 'undefined') return
    localStorage.removeItem(CART_KEY)
    localStorage.removeItem(GRAND_TOTAL_KEY)
  }

  // M-Pesa: create order FIRST, then initiate STK using orderId
  async function handleMpesa(e) {
    e.preventDefault()

    if (!user) {
      showToast('Please sign in to place an order.')
      return
    }
    if (!cart.length) {
      showToast('Your cart is empty.')
      return
    }

    setStatus('pending')
    setFail('')
    setDone(null)
    setTracking(null)
    setOrderId(null)

    // ✅ clear any stale pending order
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(PENDING_ORDER_KEY)
    }

    showToast('Initiating M-Pesa payment…')

    try {
      // 1) Create order FIRST
      const orderRes = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: user.id,
          customerName: form.customerName,
          phone: form.phone,
          county: form.county,
          constituency: form.constituency,
          ward: form.ward,
          town: form.town,
          cart,
          total: numericTotal,
          paid: 0,
          balance: numericTotal,
          tracking: null,
          status: 'pending',
          placedAt: new Date().toISOString(),
          source: isAuctionCart ? 'auction' : 'catalog',
          paymentMethod: 'mpesa',
        }),
      })

      if (!orderRes.ok) throw new Error('Failed to create order')
      const order = await orderRes.json()

      // ✅ Save for polling by id + persist for refresh
      setOrderId(order._id)
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(PENDING_ORDER_KEY, order._id)
      }

      // 2) Initiate STK using orderId
      const resp = await fetch('/api/pay/mpesa/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: form.phone,
          amount: depositAmount,
          orderId: order._id,
        }),
      })

      if (!resp.ok) throw new Error('Initiation failed')

      const { CheckoutRequestID, ResponseCode, errorMessage } = await resp.json()

      if (ResponseCode !== '0' || !CheckoutRequestID) {
        throw new Error(errorMessage || 'STK Push failed')
      }

      showToast('Approve the prompt on your phone…')

      // ✅ tracking is UI only; polling uses orderId
      setTracking(CheckoutRequestID)
    } catch (err) {
      showToast('Error: ' + (err.message || 'Unknown error'))
      setStatus('failed')
      setFail(err.message || 'Payment initiation failed')

      // ✅ don’t keep a broken pending order
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(PENDING_ORDER_KEY)
      }
    }
  }

  // ✅ POLL for M-Pesa result by orderId (works even if tracking is lost)
  useEffect(() => {
    if (method !== 'mpesa' || !orderId) return

    let cancelled = false

    const iv = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${orderId}`, { cache: 'no-store' })
        if (!res.ok) return

        const o = await res.json()
        const s = o?.status
        const failedReason = o?.failedReason

        // ✅ stop on partial too
        if (s === 'paid' || s === 'partial' || s === 'failed') {
          clearInterval(iv)
          if (cancelled) return

          setStatus(s)

          if (s === 'paid' || s === 'partial') {
            clearCartStorage()

            if (typeof window !== 'undefined') {
              sessionStorage.removeItem(PENDING_ORDER_KEY)
            }

            setDone({
              customerName: form.customerName,
              paid: Number(o.paid || 0),
              balance: Number(o.balance || 0),
              isAuction: isAuctionCart,
            })
          } else {
            setFail(failedReason || 'Payment failed')

            if (typeof window !== 'undefined') {
              sessionStorage.removeItem(PENDING_ORDER_KEY)
            }
          }
        }
      } catch (err) {
        console.error('M-Pesa poll error:', err)
      }
    }, 2000)

    return () => {
      cancelled = true
      clearInterval(iv)
    }
  }, [method, orderId, form.customerName, isAuctionCart])

  // CARD: single-step create & clear (regular orders only)
  const onCardSuccess = async (paymentIntent) => {
    if (!user) {
      showToast('Please sign in to place an order.')
      return
    }
    if (!cart.length) {
      showToast('Your cart is empty.')
      return
    }

    showToast('Card payment succeeded!')

    const payload = {
      user: user.id,
      customerName: form.customerName,
      phone: form.phone,
      county: form.county,
      constituency: form.constituency,
      ward: form.ward,
      town: form.town,
      cart,
      total: numericTotal,
      paid: depositAmount,
      balance: numericTotal - depositAmount,
      tracking: paymentIntent.id,
      status: 'paid',
      placedAt: new Date().toISOString(),
      source: 'catalog',
      paymentMethod: 'card',
    }

    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    if (!res.ok) {
      showToast('Order creation failed')
      setStatus('failed')
      return
    }

    await decrementInventory(cart)
    clearCartStorage()

    setDone({ ...payload, isAuction: false })
    setStatus('paid')
  }

  const onCardError = (msg) => {
    showToast(msg || 'Card payment error')
    setStatus('failed')
    setFail(msg || 'Card payment error')
  }

  // --- UI states ---------------------------------------------------

  // ✅ Waiting screen survives refresh (uses orderId)
  if (status === 'pending' && orderId) {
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

  // ✅ success screen for paid OR partial
  if ((status === 'paid' || status === 'partial') && completedOrder) {
    return (
      <div className="container py-4">
        <Head>
          <title>Thank You • EfarmerKE</title>
        </Head>
        <h2>Thank you, {completedOrder.customerName}!</h2>

        {completedOrder.isAuction ? (
          <>
            <p className="text-success">
              Full amount of KSH {Number(completedOrder.paid || 0).toLocaleString()} received.
            </p>
            <p>We’ll contact you shortly with delivery details.</p>
          </>
        ) : (
          <>
            <p>
              Your 50% deposit of KSH {Number(completedOrder.paid || 0).toLocaleString()} was
              successful.
            </p>
            <p className="text-success">
              Remaining KSH {Number(completedOrder.balance || 0).toLocaleString()} due on delivery.
            </p>
          </>
        )}

        <button
          className="btn btn-success"
          onClick={() => router.push(completedOrder.isAuction ? '/auctions' : '/products')}
        >
          Back to {completedOrder.isAuction ? 'Auctions' : 'Goats'}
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

  // --- main checkout form ---
  return (
    <>
      <Head>
        <title>Checkout • EfarmerKE</title>
      </Head>
      <div className="container py-4">
        <Link href="/products" legacyBehavior>
          <a className="btn btn-success mb-4">← Browse Goats</a>
        </Link>
        <h2>Checkout</h2>

        {cart.length === 0 ? (
          <p>Your cart is empty.</p>
        ) : (
          <>
            <div className="mb-2">
              {isAuctionCart ? (
                <div className="alert alert-info">
                  <strong>Auction order:</strong> Full payment required at checkout.
                </div>
              ) : (
                <div className="alert alert-secondary">
                  <strong>Regular order:</strong> 50% deposit now, balance on delivery.
                </div>
              )}
            </div>

            {/* Payment method selection */}
            <div className="mb-4">
              <label className="me-3">
                <input
                  type="radio"
                  checked={method === 'mpesa'}
                  onChange={() => setMethod('mpesa')}
                />{' '}
                M-Pesa
              </label>

              {canUseCard && (
                <label className="ms-3">
                  <input
                    type="radio"
                    checked={method === 'card'}
                    onChange={() => setMethod('card')}
                  />{' '}
                  Credit/Debit Card
                </label>
              )}
              {!hasStripe && !isAuctionCart && (
                <div className="small text-muted mt-1">Card payments are currently unavailable.</div>
              )}
            </div>

            {/* Address + Mpesa submit */}
            <form
              className="mb-4"
              onSubmit={method === 'mpesa' ? handleMpesa : (e) => e.preventDefault()}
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

              <fieldset className="border p-3 my-3">
                <legend className="float-none w-auto px-2">Delivery Address</legend>
                <div className="row g-3">
                  <div className="col-md-3">
                    <label className="form-label">
                      County {lockedCounty && <span className="text-muted">(locked)</span>}
                    </label>
                    <select
                      name="county"
                      className="form-select"
                      required
                      value={form.county}
                      onChange={handleChange}
                      disabled={lockedCounty}
                      title={lockedCounty ? 'County is set from your cart selection' : 'Select your county'}
                    >
                      <option value="">-- Select County --</option>
                      {counties.map((c) => (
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
                      {constituencies.map((c) => (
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
                      {wards.map((w) => (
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
                  {payNowLabel} with M-Pesa
                </button>
              )}
            </form>

            {/* Card payment section (regular orders only) */}
            {method === 'card' && canUseCard && stripePromise && (
              <Elements stripe={stripePromise}>
                <StripeCardForm
                  amount={depositAmount * 100} // cents
                  label={payNowLabel + ' with Card'}
                  onSuccess={onCardSuccess}
                  onError={onCardError}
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
