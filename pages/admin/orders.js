// pages/admin/orders.js
import Head from 'next/head'
import Link from 'next/link'
import { useEffect, useState, Fragment } from 'react'

// define order status sequence
const STEPS = [
  'pending',
  'paid',
  'packed',
  'out_for_delivery',
  'delivered'
]

export default function AdminOrders() {
  const [orders, setOrders]     = useState([])
  const [loading, setLoading]   = useState(true)
  const [updating, setUpdating] = useState(false)
  const [expanded, setExpanded] = useState({})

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

  // toggle details for a given tracking
  const toggleDetails = tracking => {
    setExpanded(e => ({ ...e, [tracking]: !e[tracking] }))
  }

  // send PATCH to advance order status
  const updateStatus = async (tracking, nextStatus) => {
    setUpdating(true)
    try {
      const res = await fetch(`/api/orders/${tracking}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      })
      if (!res.ok) throw new Error('Failed to update status')
      const updatedList = await fetch('/api/orders').then(r => r.json())
      setOrders(updatedList)
    } catch (err) {
      console.error(err)
    } finally {
      setUpdating(false)
    }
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
                  <th>Status</th>
                  <th>Placed At</th>
                  <th>Details</th>
                  <th>Next Action</th>
                </tr>
              </thead>
              <tbody>
                {orders.map(o => {
                  const idx  = STEPS.indexOf(o.status)
                  const next = STEPS[idx + 1]
                  return (
                    <Fragment key={o._id}>
                      <tr>
                        <td>{o.tracking}</td>
                        <td>{o.customerName}</td>
                        <td>{o.phone}</td>
                        <td>
                          <span className={
                            o.status === 'paid'
                              ? 'badge bg-success'
                              : 'badge bg-warning text-dark'
                          }>
                            {o.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td>{new Date(o.placedAt).toLocaleString()}</td>
                        <td>
                          <button
                            className="btn btn-sm btn-info"
                            onClick={() => toggleDetails(o.tracking)}
                          >
                            {expanded[o.tracking] ? 'Hide' : 'View'} Details
                          </button>
                        </td>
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
                      </tr>

                      {expanded[o.tracking] && (
                        <tr>
                          <td colSpan={7} className="p-0">
                            <table className="table mb-4 mb-0">
                              <thead className="table-light">
                                <tr>
                                  <th>Item</th>
                                  <th>Gender</th>
                                  <th>Age</th>
                                  <th>Unit Price</th>
                                  <th>Qty</th>
                                  <th>Subtotal</th>
                                </tr>
                              </thead>
                              <tbody>
                                {o.items.map(i => (
                                  <tr key={i.id}>
                                    <td>{i.name}</td>
                                    <td>{i.gender || '—'}</td>
                                    <td>{i.ageRange || '—'}</td>
                                    <td>KSH {i.price.toLocaleString()}</td>
                                    <td>{i.quantity}</td>
                                    <td>
                                      KSH {(i.price * i.quantity).toLocaleString()}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                <tr>
                                  <td colSpan={5} className="text-end fw-bold">Total:</td>
                                  <td className="fw-bold">
                                    KSH {o.items
                                      .reduce((sum, i) => sum + i.price * i.quantity, 0)
                                      .toLocaleString()
                                    }
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </td>
                        </tr>
                      )}
                    </Fragment>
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
