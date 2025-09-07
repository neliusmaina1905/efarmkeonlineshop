// pages/pay/[token].js
import Head from 'next/head'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useState, useContext } from 'react'
import { loadStripe } from '@stripe/stripe-js'
import {
  Elements,
  CardElement,
  useStripe,
  useElements
} from '@stripe/react-stripe-js'

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PK)

function CardPay({ amount, label, onSuccess, onError }) {
  const stripe = useStripe()
  const elements = useElements()
  const [busy, setBusy] = useState(false)

  const handle = async (e) => {
    e.preventDefault()
    if (!stripe || !elements) return
    setBusy(true)
    try {
      const { clientSecret } = await fetch('/api/pay/stripe/create-payment-intent', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ amount })
      }).then(r=>r.json())
      const { error, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
        payment_method: { card: elements.getElement(CardElement) }
      })
      if (error) onError(error.message)
      else if (paymentIntent.status === 'succeeded') onSuccess(paymentIntent.id)
    } catch (e) {
      onError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handle}>
      <div className="mb-3">
        <CardElement options={{ style:{ base:{ fontSize:'16px' } } }} />
      </div>
      <button className="btn btn-primary" disabled={!stripe || busy}>
        {busy ? 'Processing…' : label}
      </button>
    </form>
  )
}

export default function PayByToken() {
  const router = useRouter()
  const { token } = router.query
  const [order, setOrder] = useState(null)
  const [phone, setPhone] = useState('')
  const [status, setStatus] = useState(null) // 'pending' | 'paid' | 'failed'
  const [fail, setFail] = useState('')
  const [toast, setToast] = useState('')
  const [tracking, setTracking] = useState(null)

  const depositAmount = useMemo(() => {
    if (!order) return 0
    const total = Number(order.total || 0)
    // Auction => 100% ; Regular => 50%
    return order.source === 'auction' ? total : Math.round(total * 0.5)
  }, [order])

  const showToast = (m) => {
    setToast(m)
    setTimeout(()=>setToast(''), 3000)
  }

  useEffect(() => {
    if (!token) return
    ;(async () => {
      const res = await fetch(`/api/payment-links/${token}`, { cache:'no-store' })
      if (!res.ok) {
        showToast('Invalid or expired link.')
        return
      }
      const data = await res.json()
      setOrder(data)
      setPhone(data.phone || '')
    })()
  }, [token])

  // M-Pesa flow: initiate then poll like checkout using tracking id
  const payMpesa = async (e) => {
    e.preventDefault()
    if (!order) return
    try {
      setStatus('pending')
      const resp = await fetch('/api/pay/mpesa/initiate', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ phone, amount: depositAmount })
      })
      if (!resp.ok) throw new Error('M-Pesa initiation failed')
      const { CheckoutRequestID, ResponseCode } = await resp.json()
      if (ResponseCode !== '0') throw new Error('STK Push failed')
      setTracking(CheckoutRequestID)

      // Attach tracking to order & set pending
      await fetch('/api/orders', {
        method:'PATCH',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({
          token, // tell server which order (by token) to update
          patch: { status:'pending', tracking: CheckoutRequestID, paymentMethod:'mpesa' }
        })
      })
      showToast('Approve payment on your phone.')
    } catch (e) {
      setStatus('failed')
      setFail(e.message)
    }
  }

  // Poll order by tracking (your existing /api/orders/[tracking] behavior)
  useEffect(() => {
    if (!tracking) return
    const iv = setInterval(async () => {
      const res = await fetch(`/api/orders/${tracking}`, { cache:'no-store' })
      if (!res.ok) return
      const { status: s, failedReason } = await res.json()
      if (s === 'paid' || s === 'failed') {
        clearInterval(iv)
        setStatus(s)
        if (s === 'paid') {
          // Mark paid via token (so we can decrement inventory server-side)
          await fetch('/api/orders', {
            method:'PATCH',
            headers:{'Content-Type':'application/json'},
            body: JSON.stringify({
              token,
              patch: { status:'paid' }
            })
          })
          setToast('Payment successful!')
        } else {
          setFail(failedReason || 'Payment failed')
        }
      }
    }, 2000)
    return () => clearInterval(iv)
  }, [tracking, token])

  const onCardSuccess = async (piId) => {
    try {
      // mark paid & let server decrement inventory
      const res = await fetch('/api/orders', {
        method:'PATCH',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({
          token,
          patch: { status:'paid', tracking: piId, paymentMethod:'card' }
        })
      })
      if (!res.ok) throw new Error('Could not update order')
      setStatus('paid')
      showToast('Card payment successful!')
    } catch (e) {
      setStatus('failed')
      setFail(e.message)
    }
  }

  if (!order) {
    return (
      <div className="container py-4">
        <Head><title>Pay • EfarmerKE</title></Head>
        <p>Loading…</p>
      </div>
    )
  }

  if (status === 'paid') {
    return (
      <div className="container py-4">
        <Head><title>Thank You • EfarmerKE</title></Head>
        <h2>Thank you, {order.customerName}!</h2>
        <p className="text-success">Payment received.</p>
      </div>
    )
  }

  if (status === 'failed') {
    return (
      <div className="container py-4">
        <Head><title>Payment Failed • EfarmerKE</title></Head>
        <h2>Payment Failed</h2>
        <p>{fail}</p>
      </div>
    )
  }

  return (
    <>
      <Head><title>Pay • EfarmerKE</title></Head>
      <div className="container py-4">
        <h2 className="mb-3">Complete Your Payment</h2>
        <div className="row g-4">
          <div className="col-md-7">
            <div className="card">
              <div className="card-body">
                <h5 className="mb-3">Order Summary</h5>
                <table className="table table-sm">
                  <thead>
                    <tr><th>Item</th><th>Qty</th><th>Subtotal</th></tr>
                  </thead>
                  <tbody>
                    {order.cart.map((i, idx) => (
                      <tr key={idx}>
                        <td>{i.name}</td>
                        <td>{i.quantity}</td>
                        <td>KSH {(Number(i.price||0) * Number(i.quantity||0)).toLocaleString()}</td>
                      </tr>
                    ))}
                    <tr>
                      <td colSpan={2} className="text-end fw-bold">Total</td>
                      <td className="fw-bold">KSH {Number(order.total||0).toLocaleString()}</td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="text-end">Amount to pay now</td>
                      <td><strong>KSH {depositAmount.toLocaleString()}</strong> {order.source==='auction' ? '(full)' : '(50% deposit)'}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="mb-3">
                  <label className="form-label">M-Pesa Phone</label>
                  <input className="form-control" value={phone} onChange={e=>setPhone(e.target.value)} />
                </div>
                <button className="btn btn-success me-2" onClick={payMpesa}>
                  Pay with M-Pesa (STK)
                </button>
              </div>
            </div>
          </div>

          <div className="col-md-5">
            <div className="card">
              <div className="card-body">
                <h5 className="mb-3">Or pay by Card</h5>
                <Elements stripe={stripePromise}>
                  <CardPay
                    amount={depositAmount * 100}
                    label={`Pay KSH ${depositAmount.toLocaleString()} by Card`}
                    onSuccess={onCardSuccess}
                    onError={(m)=>{ setStatus('failed'); setFail(m) }}
                  />
                </Elements>
              </div>
            </div>
          </div>
        </div>
      </div>

      {toast && (
        <div className="position-fixed bottom-0 end-0 p-3" style={{ zIndex: 2000 }}>
          <div className="toast show">{toast}</div>
        </div>
      )}
    </>
  )
}
