// pages/pay/[token].js
import Head from 'next/head'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useState } from 'react'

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
    setTimeout(() => setToast(''), 3000)
  }

  // Load order from token
  useEffect(() => {
    if (!token) return
    ;(async () => {
      try {
        const res = await fetch(`/api/payment-links/${token}`, { cache: 'no-store' })
        if (!res.ok) {
          showToast('Invalid or expired link.')
          return
        }
        const data = await res.json()
        setOrder(data)
        setPhone(data.phone || '')
      } catch (e) {
        showToast(e.message || 'Failed to load payment link.')
      }
    })()
  }, [token])

  // M-Pesa flow: initiate then poll
  const payMpesa = async (e) => {
    e.preventDefault()
    if (!order?._id) return

    try {
      setStatus('pending')
      showToast('Initiating M-Pesa payment…')

      // 1) Initiate STK using orderId (THIS IS THE FIX)
      const resp = await fetch('/api/pay/mpesa/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          amount: depositAmount,
          orderId: order._id, // ✅ IMPORTANT
        }),
      })

      if (!resp.ok) throw new Error('M-Pesa initiation failed')
      const data = await resp.json()

      const { CheckoutRequestID, ResponseCode, errorMessage } = data

      if (ResponseCode !== '0' || !CheckoutRequestID) {
        throw new Error(errorMessage || 'STK Push failed')
      }

      // 2) Update the order to store tracking using your existing PATCH route
      // /api/orders/[tracking].js supports "id OR tracking" in the URL
      const patchRes = await fetch(`/api/orders/${order._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'pending',
          newTracking: CheckoutRequestID,
          // paid is managed by callback, so we don’t force it here
        }),
      })

      if (!patchRes.ok) {
        // Not fatal to STK itself, but you want to know
        console.warn('Order PATCH failed:', await patchRes.text())
      }

      setTracking(CheckoutRequestID)
      showToast('Approve payment on your phone.')
    } catch (e) {
      setStatus('failed')
      setFail(e.message || 'Payment initiation failed')
    }
  }

  // Poll order by tracking (CheckoutRequestID)
  useEffect(() => {
    if (!tracking) return

    const iv = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${tracking}`, { cache: 'no-store' })
        if (!res.ok) return

        const { status: s, failedReason } = await res.json()

        if (s === 'paid' || s === 'failed') {
          clearInterval(iv)
          setStatus(s)

          if (s === 'paid') {
            showToast('Payment successful!')
          } else {
            setFail(failedReason || 'Payment failed')
          }
        }
      } catch (e) {
        console.error('Polling error:', e)
      }
    }, 2000)

    return () => clearInterval(iv)
  }, [tracking])

  // UI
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

        <div className="card">
          <div className="card-body">
            <h5 className="mb-3">Order Summary</h5>

            <table className="table table-sm">
              <thead>
                <tr><th>Item</th><th>Qty</th><th>Subtotal</th></tr>
              </thead>
              <tbody>
                {(order.cart || []).map((i, idx) => (
                  <tr key={idx}>
                    <td>{i.name}</td>
                    <td>{i.quantity}</td>
                    <td>
                      KSH {(Number(i.price || 0) * Number(i.quantity || 0)).toLocaleString()}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={2} className="text-end fw-bold">Total</td>
                  <td className="fw-bold">KSH {Number(order.total || 0).toLocaleString()}</td>
                </tr>
                <tr>
                  <td colSpan={2} className="text-end">Amount to pay now</td>
                  <td>
                    <strong>KSH {depositAmount.toLocaleString()}</strong>{' '}
                    {order.source === 'auction' ? '(full)' : '(50% deposit)'}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="mb-3">
              <label className="form-label">M-Pesa Phone</label>
              <input
                className="form-control"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="07xxxxxxxx or 2547xxxxxxxx"
              />
            </div>

            <button className="btn btn-success" onClick={payMpesa}>
              Pay with M-Pesa (STK)
            </button>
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
