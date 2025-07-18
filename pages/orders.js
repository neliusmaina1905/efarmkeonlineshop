// pages/orders.js
import { useSession } from 'next-auth/react'
import { useEffect, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'

export default function MyOrdersPage() {
  const { data: session, status } = useSession()
  const [orders, setOrders] = useState([])

  useEffect(() => {
    if (status === 'authenticated') {
      fetch('/api/orders/user')
        .then(res => res.json())
        .then(setOrders)
        .catch(console.error)
    }
  }, [status])

  if (status === 'loading') {
    return <p>Loading…</p>
  }
  if (!session) {
    return (
      <div className="container py-4">
        <p>
          Please <Link href="/signin">sign in</Link> to see your orders.
        </p>
      </div>
    )
  }

  return (
    <>
      <Head><title>My Orders • EfarmerKE</title></Head>
      <div className="container py-4">
        <h2 className="mb-4">Your Orders</h2>
        {orders.length === 0 ? (
          <p>
            No orders yet. <Link href="/products">Browse goats</Link>
          </p>
        ) : (
          <ul className="list-group">
            {orders.map(o => (
              <li key={o.tracking} className="list-group-item d-flex justify-content-between align-items-center">
                <div>
                  <strong>{o.tracking}</strong> &mdash; {o.status}{' '}
                  <em>({new Date(o.placedAt).toLocaleString()})</em>
                </div>
                <Link href="/orders" legacyBehavior>
                  <a className="btn btn-sm btn-outline-primary">Track &raquo;</a>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
