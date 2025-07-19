// pages/tracking.js

import { useRouter } from 'next/router'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import Head from 'next/head'

const STATUS_STEPS = [
  { key: 'pending',         label: 'Payment initiated'     },
  { key: 'paid',            label: 'Payment confirmed'     },
  { key: 'packed',          label: 'Order packed'          },
  { key: 'out_for_delivery',label: 'Out for delivery'      },
  { key: 'delivered',       label: 'Delivered'             },
]

export default function Tracking() {
  const router = useRouter()
  const { code } = router.query

  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')

  useEffect(() => {
    if (!code) return
    setLoading(true)
    setError('')
    fetch(`/api/orders/${code}`, { cache: 'no-store' })
      .then(res => {
        if (!res.ok) {
          if (res.status === 404) throw new Error('Order not found')
          throw new Error('Lookup failed')
        }
        return res.json()
      })
      .then(data => setOrder({ tracking: code, ...data }))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [code])

  return (
    <>
      <Head><title>Track Order • EfarmerKE</title></Head>
      <nav className="nav px-3 py-2" style={{ background: '#001f3f' }}>
        <Link href="/" className="text-white me-3">Home</Link>
        <Link href="/products" className="text-white">Browse Goats</Link>
      </nav>

      <div className="container py-4">
        <h2 className="mb-4">Track Your Order</h2>

        {!code && (
          <p>Invalid link. No tracking code provided.</p>
        )}

        {code && loading && <p>Loading…</p>}

        {code && error && (
          <div className="alert alert-danger">{error}</div>
        )}

        {order && (
          <>
            <h5>
              Tracking Code: <strong>{order.tracking}</strong>
            </h5>
            <ul className="list-group mb-3">
              {STATUS_STEPS.map((step, idx) => {
                const active = idx <= STATUS_STEPS.findIndex(s => s.key === order.status)
                return (
                  <li
                    key={step.key}
                    className={`list-group-item d-flex justify-content-between align-items-center ${active ? 'active' : ''}`}
                  >
                    {step.label}
                    {active && <span className="badge bg-light text-dark">✓</span>}
                  </li>
                )
              })}
            </ul>
            <Link href="/orders" legacyBehavior>
              <a className="btn btn-link">← Back to My Orders</a>
            </Link>
          </>
        )}
      </div>
    </>
  )
}
