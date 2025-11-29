// pages/checkout.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useContext, useMemo } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../context/AuthContext'
import { loadStripe } from '@stripe/stripe-js'
import {
  Elements,
  CardElement,
  useStripe,
  useElements,
} from '@stripe/react-stripe-js'
import locations from '../data/locations.json'

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PK)

// Persisted county key (same used on product page)
const COUNTY_KEY = 'efarmerke_auction_county'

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
      const { clientSecret } = await fetch(
        '/api/pay/stripe/create-payment-intent',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount }), // amount in cents
        }
      ).then((r) => r.json())

      // 2) Confirm with Stripe
      const { error, paymentIntent } = await stripe.confirmCardPayment(
        clientSecret,
        {
          payment_method: { card: elements.getElement(CardElement) },
        }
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
  const [method, setMethod] = useState('mpesa')
  const [tracking, setTracking] = useState(null)
  const [status, setStatus] = useState(null) // 'pending' | 'paid' | 'failed' | 'placed_cash'
  const [failReason, setFail] = useState('')
  const [completedOrder, setDone] = useState(null)
  const [toast, setToast] = useState('')

  // Detect auction cart (any item from auctions)
  const isAuctionCart = useMemo(
    () => cart.some((i) => i.source === 'auction'),
    [cart]
  )

  // Admin-initiated auction flag (e.g. /checkout?adminOrder=1)
  const adminInitiatedAuction =
    isAuctionCart && router.query.adminOrder === '1'

  // What payment methods are allowed?
  // Card => non-auction OR admin-created auction
  const canUseCard = !isAuctionCart || adminInitiatedAuction
  // Cash => any auction order
  const canUseCash = isAuctionCart

  // Amount logic:
  // - Auction carts: pay 100% now
  // - Regular carts: pay 50% deposit now
  const depositAmount = useMemo(
    () => (isAuctionCart ? total : Math.round(total * 0.5)),
    [isAuctionCart, total]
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

    const initialCart = JSON.parse(
      localStorage.getItem('efarmerke_cart') || '[]'
    )
    setCart(initialCart)

    const stored = parseInt(
      localStorage.getItem('efarmerke_grandTotal') || '0',
      10
    )
    setTotal(isNaN(stored) ? 0 : stored)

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

  // If methods become unavailable, force back to mpesa
  useEffect(() => {
    if (!canUseCard && method === 'card') {
      setMethod('mpesa')
    }
    // cash is always allowed for auctions now, so only need to guard card
  }, [canUseCard, method])

  // county → constituencies
  useEffect(() => {
    if (form.county) {
      setConstituencies(Object.keys(locations[form.county]))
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
      setWards(locations[form.county][form.constituency])
      setForm((f) => ({ ...f, ward: '', town: '' }))
    } else {
      setWards([])
    }
  }, [form.constituency, form.county])

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((f) => ({ ...f, [name]: value }))
  }

  // M-Pesa: initiate & create order
  async function handleMpesa(e) {
    e.preventDefault()
    if (!user) {
      showToast('Please sign in to place an order.')
      return
    }
    setStatus('pending')
    showToast('Initiating M-Pesa payment…')

    try {
      const resp = await fetch('/api/pay/mpesa/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: form.phone, amount: depositAmount }),
      })
      if (!resp.ok) throw new Error('Initiation failed')
      const { CheckoutRequestID, ResponseCode } = await resp.json()
      if (ResponseCode !== '0') throw new Error('STK Push failed')

      // create order immediately with amount paid now
      await fetch('/api/orders', {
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
          total,
          paid: depositAmount,
          balance: total - depositAmount, // auction => 0, regular => 50% balance
          tracking: CheckoutRequestID,
          status: 'pending',
          placedAt: new Date().toISOString(),
          source: isAuctionCart ? 'auction' : 'catalog',
          paymentMethod: 'mpesa',
        }),
      })

      showToast('Approve on phone…')
      setTracking(CheckoutRequestID)
    } catch (err) {
      showToast('Error: ' + err.message)
      setStatus('failed')
      setFail(err.message)
    }
  }

  // POLL for M-Pesa result & finalize
  useEffect(() => {
    if (!tracking || method !== 'mpesa') return
    const iv = setInterval(async () => {
      const res = await fetch(`/api/orders/${tracking}`, { cache: 'no-store' })
      if (!res.ok) return
      const { status: s, failedReason } = await res.json()
      if (s === 'paid' || s === 'failed') {
        clearInterval(iv)
        setStatus(s)

        if (s === 'paid') {
          await fetch(`/api/orders/${tracking}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'paid' }),
          })

          // decrement inventory
          await Promise.all(
            cart.map((item) =>
              fetch(`/api/products/${item.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ decrementBy: item.quantity }),
              })
            )
          )

          localStorage.removeItem('efarmerke_cart')

          setDone({
            customerName: form.customerName,
            paid: depositAmount,
            balance: total - depositAmount,
            isAuction: isAuctionCart,
          })
        } else {
          setFail(failedReason)
        }
      }
    }, 2000)
    return () => clearInterval(iv)
  }, [tracking, method, cart, depositAmount, total, form.customerName, isAuctionCart])

  // CARD: single-step create & clear
  const onCardSuccess = async (pi) => {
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
      total,
      paid: depositAmount,
      balance: total - depositAmount, // auction => 0
      tracking: pi.id,
      status: 'paid',
      placedAt: new Date().toISOString(),
      source: isAuctionCart ? 'auction' : 'catalog',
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

    await Promise.all(
      cart.map((item) =>
        fetch(`/api/products/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decrementBy: item.quantity }),
        })
      )
    )
    localStorage.removeItem('efarmerke_cart')
    setDone({ ...payload, isAuction: isAuctionCart })
    setStatus('paid')
  }

  // CASH (auctions only): create order without payment capture
  async function handleCash(e) {
    e.preventDefault()
    if (!user) {
      showToast('Please sign in to place an order.')
      return
    }
    if (!isAuctionCart) {
      showToast('Cash option is only available for auction orders.')
      return
    }

    try {
      const payload = {
        user: user.id,
        customerName: form.customerName,
        phone: form.phone,
        county: form.county,
        constituency: form.constituency,
        ward: form.ward,
        town: form.town,
        cart,
        total,
        paid: 0,
        balance: total,
        tracking: `cash_${Date.now()}`,
        status: 'pending', // awaiting cash payment
        placedAt: new Date().toISOString(),
        source: 'auction',
        paymentMethod: 'cash',
      }

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error('Order creation failed')

      // do NOT decrement inventory here
      localStorage.removeItem('efarmerke_cart')
      setDone({ ...payload, isAuction: true })
      setStatus('placed_cash')
    } catch (err) {
      showToast('Error: ' + err.message)
    }
  }

  // --- UI states ---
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
        {completedOrder.isAuction ? (
          <>
            <p className="text-success">
              Full amount of KSH {completedOrder.paid.toLocaleString()} received.
            </p>
            <p>We’ll contact you shortly with delivery details.</p>
          </>
        ) : (
          <>
            <p>
              Your 50% deposit of KSH{' '}
              {completedOrder.paid.toLocaleString()} was successful.
            </p>
            <p className="text-success">
              Remaining KSH {completedOrder.balance.toLocaleString()} due on
              delivery.
            </p>
          </>
        )}
        <button
          className="btn btn-success"
          onClick={() =>
            router.push(completedOrder.isAuction ? '/auctions' : '/products')
          }
        >
          Back to {completedOrder.isAuction ? 'Auctions' : 'Goats'}
        </button>
      </div>
    )
  }

  // Cash thank-you screen (auction-only)
  if (status === 'placed_cash' && completedOrder) {
    return (
      <div className="container py-4">
        <Head>
          <title>Order Placed • EfarmerKE</title>
        </Head>
        <h2>Thank you, {completedOrder.customerName}!</h2>
        <p className="text-success">
          Cash payment selected for your auction order.
        </p>
        <p>
          Amount due on delivery/collection:{' '}
          <strong>KSH {completedOrder.total.toLocaleString()}</strong>.
        </p>
        <p>We’ll contact you shortly with delivery arrangements.</p>
        <button className="btn btn-success" onClick={() => router.push('/auctions')}>
          Back to Auctions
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
        <Link href="/products">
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
                  {adminInitiatedAuction ? (
                    <>
                      <strong>Auction order (admin-initiated):</strong>{' '}
                      Full payment required at checkout. You may pay via
                      M-Pesa, Card, or select Cash to pay on
                      delivery/collection.
                    </>
                  ) : (
                    <>
                      <strong>Auction order:</strong> Full payment required at
                      checkout. You may pay via M-Pesa or select Cash to pay on
                      delivery/collection.
                    </>
                  )}
                </div>
              ) : (
                <div className="alert alert-secondary">
                  <strong>Regular order:</strong> 50% deposit now, balance on
                  delivery.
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

              {canUseCash && (
                <label className="ms-3">
                  <input
                    type="radio"
                    checked={method === 'cash'}
                    onChange={() => setMethod('cash')}
                  />{' '}
                  Cash
                </label>
              )}
            </div>

            {/* Address + Mpesa/Cash submit */}
            <form
              className="mb-4"
              onSubmit={
                method === 'mpesa'
                  ? handleMpesa
                  : method === 'cash'
                  ? handleCash
                  : (e) => e.preventDefault()
              }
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
                <legend className="float-none w-auto px-2">
                  Delivery Address
                </legend>
                <div className="row g-3">
                  <div className="col-md-3">
                    <label className="form-label">
                      County{' '}
                      {lockedCounty && (
                        <span className="text-muted">(locked)</span>
                      )}
                    </label>
                    <select
                      name="county"
                      className="form-select"
                      required
                      value={form.county}
                      onChange={handleChange}
                      disabled={lockedCounty}
                      title={
                        lockedCounty
                          ? 'County is set from your cart selection'
                          : 'Select your county'
                      }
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

              {method === 'cash' && canUseCash && (
                <button type="submit" className="btn btn-outline-dark">
                  Place Order (Cash)
                </button>
              )}
            </form>

            {/* Card payment section */}
            {method === 'card' && canUseCard && (
              <Elements stripe={stripePromise}>
                <StripeCardForm
                  amount={depositAmount * 100} // cents
                  label={payNowLabel + ' with Card'}
                  onSuccess={onCardSuccess}
                  onError={(msg) => showToast(msg)}
                />
              </Elements>
            )}
          </>
        )}
      </div>

      {toast && (
        <div
          className="position-fixed bottom-0 end-0 p-3"
          style={{ zIndex: 2000 }}
        >
          <div className="toast show">{toast}</div>
        </div>
      )}
    </>
  )
}
