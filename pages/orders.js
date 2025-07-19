// pages/orders.js

import { useContext, useEffect, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { AuthContext } from '../context/AuthContext'

export default function MyOrdersPage() {
  const { user } = useContext(AuthContext)
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (user?.id) {
      fetch(`/api/orders/user?userId=${user.id}`)
        .then(r => r.json())
        .then(data => setOrders(data))
        .catch(console.error)
        .finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [user])

  if (loading) return <p className="p-4">Loading…</p>
  if (!user) {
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
      <Head>
        <title>My Orders • EfarmerKE</title>
      </Head>
      <div className="container py-4">
        <h2 className="mb-4">Your Orders</h2>
        {orders.length === 0 ? (
          <p>
            No orders yet. <Link href="/products">Browse goats</Link>
          </p>
        ) : (
          <ul className="list-group">
            {orders.map(o => (
              <li
                key={o.tracking}
                className="list-group-item d-flex justify-content-between align-items-center"
              >
                <div>
                  <strong>{o.tracking}</strong> — {o.status}{' '}
                  <em>({new Date(o.placedAt).toLocaleString()})</em>
                </div>
                <Link
                  href={{
                    pathname: '/orders',
                    query: { tracking: o.tracking }
                  }}
                  legacyBehavior
                >
                  <a className="btn btn-sm btn-outline-primary">Track »</a>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
