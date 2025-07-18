import { useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'

// Define the sequence of order steps and their display labels
const statusSteps = [
  { key: 'pending', label: 'Payment initiated' },
  { key: 'paid', label: 'Payment confirmed' },
  { key: 'packed', label: 'Order packed' },
  { key: 'out_for_delivery', label: 'Out for delivery' },
  { key: 'delivered', label: 'Delivered' },
]

export default function Orders() {
  const [trackingInput, setTrackingInput] = useState('')
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Handle form submission to look up order status
  const handleLookup = async e => {
    e.preventDefault()
    setError('')
    setLoading(true)
    setOrder(null)

    try {
      const res = await fetch(`/api/orders/${trackingInput}`, { cache: 'no-store' })
      if (!res.ok) {
        if (res.status === 404) throw new Error('Order not found')
        throw new Error('Lookup failed')
      }
      const data = await res.json()
      setOrder({ tracking: trackingInput, ...data })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // Determine which step is current
  const currentIndex = order
    ? statusSteps.findIndex(s => s.key === order.status)
    : -1

  return (
    <>
      <Head>
        <title>My Orders • EfarmerKE</title>
      </Head>

      <div className="container py-4">
        <Link href="/" legacyBehavior>
          <a className="btn btn-link mb-3">← Back to Home</a>
        </Link>

        <h2 className="mb-4">Track Your Order</h2>

        <form onSubmit={handleLookup} className="mb-4">
          <div className="input-group">
            <input
              type="text"
              className="form-control"
              placeholder="Enter tracking code"
              value={trackingInput}
              onChange={e => setTrackingInput(e.target.value)}
              required
            />
            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? 'Looking up…' : 'Track Order'}
            </button>
          </div>
        </form>

        {error && <div className="alert alert-danger">{error}</div>}

        {order && (
          <>
            <h5>
              Tracking Code: <strong>{order.tracking}</strong>
            </h5>

            <ul className="list-group mb-3">
              {statusSteps.map((step, idx) => (
                <li
                  key={step.key}
                  className={`list-group-item d-flex justify-content-between align-items-center
                    ${idx <= currentIndex ? 'active' : ''}`}
                >
                  {step.label}
                  {idx <= currentIndex && (
                    <span className="badge bg-light text-dark">✓</span>
                  )}
                </li>
              ))}
            </ul>

            {order.status === 'failed' && (
              <div className="alert alert-warning">
                Payment failed: {order.failedReason || 'Unknown reason'}
              </div>
            )}
          </>
        )}
      </div>
    </>
  )
}
