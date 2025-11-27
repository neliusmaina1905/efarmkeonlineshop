// pages/admin/orders.js
import React, { useEffect, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'

// Order status sequence (includes "partial" for cash deposits)
const STEPS = [
  'partial',            // deposit taken
  'pending',            // waiting to be processed / pooled
  'paid',
  'packed',
  'out_for_delivery',
  'delivered'
]

// helper to get a stable order id for API + keys
const getOrderId = (o) => o._id || o.id || null

// helper to show something as "tracking" in the table
const getTrackingLabel = (o) => {
  if (o.tracking) return o.tracking
  const id = getOrderId(o)
  if (id) return id.slice(-8)   // last 8 chars of Mongo id
  return '—'
}

export default function AdminOrders() {
  const [orders, setOrders]     = useState([])
  const [loading, setLoading]   = useState(true)
  const [updating, setUpdating] = useState(false)
  const [expanded, setExpanded] = useState(null) // stores orderId of expanded row

  // Fetch all orders on mount
  useEffect(() => {
    async function loadOrders() {
      setLoading(true)
      try {
        const res = await fetch('/api/orders')
        if (!res.ok) throw new Error('Failed to load orders')
        const data = await res.json()
        const list = Array.isArray(data)
          ? data
          : (data.items || data.orders || [])
        setOrders(list || [])
      } catch (e) {
        console.error('Error loading orders:', e)
        setOrders([])
      } finally {
        setLoading(false)
      }
    }
    loadOrders()
  }, [])

  // Advance order status – uses orderId (Mongo _id / id), not tracking
  const updateStatus = async (orderId, nextStatus) => {
    if (!orderId) {
      console.error('Missing orderId for status update')
      return
    }

    setUpdating(true)
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      })
      if (!res.ok) throw new Error('Failed to update status')

      // refresh list after update
      const refreshed = await fetch('/api/orders')
      const data = await refreshed.json()
      const list = Array.isArray(data)
        ? data
        : (data.items || data.orders || [])
      setOrders(list || [])
    } catch (e) {
      console.error('Update status error:', e)
    } finally {
      setUpdating(false)
    }
  }

  // Toggle detail view (by orderId)
  const toggleDetails = (orderId) => {
    setExpanded(prev => (prev === orderId ? null : orderId))
  }

  // small helper for badge classes
  const statusBadgeClass = (status) => {
    if (status === 'paid' || status === 'delivered') return 'badge bg-success'
    if (status === 'packed' || status === 'out_for_delivery') return 'badge bg-info text-dark'
    return 'badge bg-warning text-dark' // partial, pending, others
  }

  return (
    <>
      <Head>
        <title>Admin • Orders</title>
        <link
          href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css"
          rel="stylesheet"
        />
      </Head>

      <nav className="navbar navbar-expand-lg" style={{ backgroundColor: '#001f3f' }}>
        <div className="container-fluid">
          <Link href="/" className="navbar-brand text-white">
            EfarmerKE Admin
          </Link>
          <div className="collapse navbar-collapse">
            <ul className="navbar-nav ms-auto">
              <li className="nav-item">
                <Link href="/admin/products" className="nav-link text-white">
                  Products
                </Link>
              </li>
              <li className="nav-item">
                <Link href="/admin/orders" className="nav-link text-white">
                  Orders
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </nav>

      <main className="container py-5">
        <h2 className="mb-4 text-primary">Customer Orders</h2>

        {loading ? (
          <p>Loading orders…</p>
        ) : orders.length === 0 ? (
          <p>No orders found.</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-striped align-middle">
              <thead className="table-dark">
                <tr>
                  <th>Tracking</th>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Delivery Address</th>
                  <th>Status</th>
                  <th>Placed At</th>
                  <th>Next Action</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {orders.map(o => {
                  const orderId      = getOrderId(o)
                  const trackingText = getTrackingLabel(o)

                  const idx  = STEPS.indexOf(o.status)
                  const next = idx === -1 ? null : STEPS[idx + 1]

                  const isExpanded = expanded === orderId

                  return (
                    <React.Fragment key={orderId || trackingText}>
                      <tr>
                        <td>{trackingText}</td>
                        <td>{o.customerName}</td>
                        <td>{o.phone}</td>

                        {/* Delivery address – two lines */}
                        <td>
                          {o.county}, {o.constituency}
                          <br />
                          {o.ward}, {o.town}
                        </td>

                        <td>
                          <span className={statusBadgeClass(o.status)}>
                            {String(o.status || '').replace(/_/g, ' ') || 'unknown'}
                          </span>
                        </td>

                        <td>
                          {o.placedAt
                            ? new Date(o.placedAt).toLocaleString()
                            : '—'}
                        </td>

                        <td>
                          {next ? (
                            <button
                              className="btn btn-sm btn-primary"
                              disabled={updating}
                              onClick={() => updateStatus(orderId, next)}
                            >
                              Mark “{next.replace(/_/g, ' ')}”
                            </button>
                          ) : (
                            <span>—</span>
                          )}
                        </td>

                        <td>
                          <button
                            className="btn btn-sm btn-secondary"
                            onClick={() => toggleDetails(orderId)}
                          >
                            {isExpanded ? 'Hide Details' : 'View Details'}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr>
                          <td colSpan={8} className="bg-light">
                            <h6>Order Items</h6>
                            <table className="table table-bordered mb-0">
                              <thead>
                                <tr>
                                  <th>Name</th>
                                  <th>Gender</th>
                                  <th>Age</th>
                                  <th>Qty</th>
                                  <th>Price</th>
                                  <th>Subtotal</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(o.cart || []).map((item, i) => (
                                  <tr key={i}>
                                    <td>{item.name}</td>
                                    <td>{item.gender}</td>
                                    <td>{item.ageRange}</td>
                                    <td>{item.quantity}</td>
                                    <td>
                                      KSH {Number(item.price || 0).toLocaleString()}
                                    </td>
                                    <td>
                                      KSH {(
                                        Number(item.price || 0) *
                                        Number(item.quantity || 0)
                                      ).toLocaleString()}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <footer className="text-center py-3" style={{ backgroundColor: '#001f3f' }}>
        <p className="mb-0 text-white">© 2025 EfarmerKE</p>
      </footer>
    </>
  )
}
