// pages/admin/orders.js
import Head from 'next/head'
import Link from 'next/link'
import { useEffect, useState } from 'react'

// define order status sequence
const STEPS = [
  'pending',
  'paid',
  'packed',
  'out_for_delivery',
  'delivered'
]

export default function AdminOrders() {
  const [orders, setOrders]       = useState([])
  const [loading, setLoading]     = useState(true)
  const [updating, setUpdating]   = useState(false)
  const [expanded, setExpanded]   = useState(null) // tracking of expanded order

  // fetch all orders on mount
  useEffect(() => {
    fetch('/api/orders')
      .then(res => res.json())
      .then(data => {
        setOrders(data)
        setLoading(false)
      })
      .catch(err => {
        console.error(err)
        setLoading(false)
      })
  }, [])

  // advance order status
  const updateStatus = async (tracking, nextStatus) => {
    setUpdating(true)
    try {
      const res = await fetch(
        `/api/orders/${tracking}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus })
        }
      )
      if (!res.ok) throw new Error('Failed to update status')
      const updatedList = await fetch('/api/orders').then(r => r.json())
      setOrders(updatedList)
    } catch (err) {
      console.error(err)
    } finally {
      setUpdating(false)
    }
  }

  // toggle detail view
  const toggleDetails = tracking => {
    setExpanded(prev => (prev === tracking ? null : tracking))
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
                  <th>Delivery Address</th>    {/* ← added */}
                  <th>Status</th>
                  <th>Placed At</th>
                  <th>Next Action</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {orders.map(o => {
                  const idx        = STEPS.indexOf(o.status)
                  const next       = STEPS[idx + 1]
                  const isExpanded = expanded === o.tracking
                  return (
                    <tbody key={o._id}>
                      <tr>
                        <td>{o.tracking}</td>
                        <td>{o.customerName}</td>
                        <td>{o.phone}</td>
                        <td>
                          {o.address}
                          <br/>
                          <small>
                            {o.town}, {o.ward}<br/>
                            {o.constituency}, {o.county}
                          </small>
                        </td>
                        <td>
                          <span
                            className={
                              o.status === 'paid'
                                ? 'badge bg-success'
                                : 'badge bg-warning text-dark'
                            }
                          >
                            {o.status.replace('_',' ')}
                          </span>
                        </td>
                        <td>{new Date(o.placedAt).toLocaleString()}</td>
                        <td>
                          {next ? (
                            <button
                              className="btn btn-sm btn-primary"
                              disabled={updating}
                              onClick={() => updateStatus(o.tracking, next)}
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
                            onClick={() => toggleDetails(o.tracking)}
                          >
                            {isExpanded ? 'Hide Details' : 'View Details'}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={8} className="bg-light">
                            <h6>Order Items</h6>
                            <table className="table table-bordered">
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
                                {o.cart.map((item, i) => (
                                  <tr key={i}>
                                    <td>{item.name}</td>
                                    <td>{item.gender}</td>
                                    <td>{item.ageRange}</td>
                                    <td>{item.quantity}</td>
                                    <td>KSH {item.price.toLocaleString()}</td>
                                    <td>
                                      KSH {(item.price * item.quantity).toLocaleString()}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </tbody>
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
