// pages/tracking.js
import { useRouter } from 'next/router'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import Head from 'next/head'

export default function Tracking() {
  const router = useRouter()
  const { code } = router.query

  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [payProcessing, setPayProcessing] = useState(false)
  const [toast, setToast] = useState('')

  const STATUS_STEPS = [
    { key: 'pending', label: 'Payment initiated' },
    { key: 'paid', label: 'Deposit paid' },
    { key: 'packed', label: 'Order packed' },
    { key: 'out_for_delivery', label: 'Out for delivery' },
    { key: 'delivered', label: 'Delivered' },
  ]

  useEffect(() => {
    if (!code) return
    setLoading(true)
    setError('')

    fetch(`/api/orders/${code}`, { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) {
          if (res.status === 404) throw new Error('Order not found')
          throw new Error('Lookup failed')
        }
        return res.json()
      })
      .then((data) => {
        // IMPORTANT:
        // - "code" can be either orderId or tracking (your API supports both).
        // - Keep a stable identifier for PATCH (use orderId when possible).
        setOrder({
          ...data,
          orderId: data._id || (data.id ?? null), // if your API ever returns it
          lookupCode: code,                       // whatever user used to open this page
          paymentTracking: data.tracking || null,  // current checkout id if any
        })
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [code])

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  async function initiateMpesaPayment({ phone, amount, orderId }) {
    const res = await fetch('/api/pay/mpesa/initiate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, amount, orderId }), // ✅ FIX: include orderId
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }))
      throw new Error(err.error || res.statusText)
    }
    return res.json()
  }

  function pollForPayment(checkoutId) {
    return new Promise((resolve) => {
      const start = Date.now()
      const iv = setInterval(async () => {
        if (Date.now() - start > 30_000) {
          clearInterval(iv)
          return resolve(false)
        }
        try {
          const res = await fetch(`/api/orders/${checkoutId}`, { cache: 'no-store' })
          if (!res.ok) return
          const { status } = await res.json()
          if (status === 'paid') {
            clearInterval(iv)
            return resolve(true)
          }
          if (status === 'failed') {
            clearInterval(iv)
            return resolve(false)
          }
        } catch {
          /* ignore */
        }
      }, 2000)
    })
  }

  async function handlePayBalance() {
    if (!order) return
    if (!order.orderId && !mongooseLike(code)) {
      // Not blocking, but safety note (won’t show unless this weird case happens)
      showToast('Cannot identify order to attach payment. Open tracking using orderId.')
      return
    }

    setPayProcessing(true)
    showToast('Initiating payment for remaining balance…')

    try {
      // 1) STK Push for balance (must include orderId)
      const { CheckoutRequestID, ResponseCode, errorMessage } =
        await initiateMpesaPayment({
          phone: order.phone,
          amount: order.balance,
          orderId: order.orderId || code, // ✅ FIX: pass orderId (fallback to code)
        })

      if (ResponseCode !== '0' || !CheckoutRequestID) {
        throw new Error(errorMessage || 'Payment initiation failed')
      }

      showToast('Approve payment on your phone…')

      // 2) persist the new tracking ID ON THE ORDER DOCUMENT
      // Use orderId to patch (best), fallback to the original code (it can be id)
      const patchTarget = order.orderId || code

      await fetch(`/api/orders/${patchTarget}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newTracking: CheckoutRequestID, status: 'pending' }),
      })

      // 3) poll using the NEW checkout id (do NOT overwrite order identity)
      setOrder((o) => ({ ...o, paymentTracking: CheckoutRequestID }))
      showToast('Waiting for your payment confirmation…')

      const paid = await pollForPayment(CheckoutRequestID)
      if (!paid) throw new Error('Payment failed or timed out')

      // 4) after payment: update status (your business logic)
      const patch = await fetch(`/api/orders/${CheckoutRequestID}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'delivered' }),
      })
      if (!patch.ok) throw new Error('Could not update order status')

      showToast('Payment received and order delivered!')
      setOrder((o) => ({ ...o, status: 'delivered' }))
    } catch (err) {
      console.error(err)
      showToast('Error: ' + (err.message || 'Unknown error'))
    } finally {
      setPayProcessing(false)
    }
  }

  // tiny helper: detect if string looks like a Mongo ObjectId (no mongoose import in frontend)
  function mongooseLike(v) {
    return typeof v === 'string' && /^[a-fA-F0-9]{24}$/.test(v)
  }

  return (
    <>
      <Head><title>Track Order • EfarmerKE</title></Head>
      <nav className="nav px-3 py-2" style={{ background: '#001f3f' }}>
        <Link href="/" className="text-white me-3">Home</Link>
        <Link href="/products" className="text-white">Browse Goats</Link>
      </nav>

      <div className="container py-4">
        <h2 className="mb-4">Track Your Order</h2>
        {!code && <p>Invalid link. No tracking code provided.</p>}
        {code && loading && <p>Loading…</p>}
        {code && error && <div className="alert alert-danger">{error}</div>}

        {order && (
          <>
            <h5>
              Tracking Code:{' '}
              <strong>{order.paymentTracking || order.tracking || order.lookupCode}</strong>
            </h5>

            <ul className="list-group mb-3">
              {STATUS_STEPS.map((step, idx) => {
                const currentIdx = STATUS_STEPS.findIndex((s) => s.key === order.status)
                const active = currentIdx >= 0 ? idx <= currentIdx : idx === 0
                return (
                  <li
                    key={step.key}
                    className={`list-group-item d-flex justify-content-between align-items-center ${
                      active ? 'active' : ''
                    }`}
                  >
                    {step.label}
                    {active && <span className="badge bg-light text-dark">✓</span>}
                  </li>
                )
              })}
            </ul>

            {order.status === 'out_for_delivery' && (
              <button
                className="btn btn-primary"
                onClick={handlePayBalance}
                disabled={payProcessing || order.balance == null || Number(order.balance) <= 0}
              >
                {payProcessing
                  ? 'Processing…'
                  : `Pay Remaining KSH ${
                      order.balance != null ? Number(order.balance).toLocaleString() : '0'
                    }`}
              </button>
            )}

            {order.status === 'delivered' && (
              <div className="alert alert-success">Order has been delivered. Thank you!</div>
            )}

            <Link href="/orders" legacyBehavior>
              <a className="btn btn-link mt-3">← Back to My Orders</a>
            </Link>
          </>
        )}

        {toast && (
          <div className="position-fixed bottom-0 end-0 p-3" style={{ zIndex: 2000 }}>
            <div className="toast show">{toast}</div>
          </div>
        )}
      </div>
    </>
  )
}
