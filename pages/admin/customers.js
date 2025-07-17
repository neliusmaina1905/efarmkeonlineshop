// pages/admin/customers.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useRef } from 'react'
import html2canvas from 'html2canvas'
import {
  ResponsiveContainer,
  PieChart, Pie, Cell, Tooltip, Legend,
  FunnelChart, Funnel, LabelList
} from 'recharts'

export default function AdminCustomers() {
  // Baseline (legacy) values from env
  const baselineGoats = parseInt(process.env.NEXT_PUBLIC_BASELINE_GOATS || '0', 10)
  const baselineRevenue = parseInt(process.env.NEXT_PUBLIC_BASELINE_REVENUE || '0', 10)
  const baselineCustomers = parseInt(process.env.NEXT_PUBLIC_BASELINE_CUSTOMERS || '0', 10)
  const baselineNewCustomers = parseInt(process.env.NEXT_PUBLIC_BASELINE_NEW_CUSTOMERS || '0', 10)
  const baselineReturningCustomers = parseInt(process.env.NEXT_PUBLIC_BASELINE_RETURNING_CUSTOMERS || '0', 10)

  // State for dynamic customer metrics
  const [loading, setLoading] = useState(true)
  const [totalCustomers, setTotalCustomers] = useState(baselineCustomers)
  const [newCustomers, setNewCustomers] = useState(baselineNewCustomers)
  const [returningCustomers, setReturningCustomers] = useState(baselineReturningCustomers)
  const [avgOrderValue, setAvgOrderValue] = useState(
    baselineGoats > 0
      ? Math.round(baselineRevenue / baselineGoats)
      : 0
  )

  // Live funnel metrics (start with your hard‑coded chart values)
  const [funnelMetrics, setFunnelMetrics] = useState({
    visits:    10000,
    addToCart:  6000,
    checkouts:  4000,
    purchases:  4200
  })

  // Snapshot flags
  const [snapSummary, setSnapSummary] = useState(false)
  const [snapPie, setSnapPie] = useState(false)
  const [snapFunnel, setSnapFunnel] = useState(false)

  // Refs for HTML to canvas
  const summaryRef   = useRef(null)
  const pieCardRef   = useRef(null)
  const funnelCardRef = useRef(null)

  // Fetch customer metrics once
  useEffect(() => {
    async function fetchCustomerMetrics() {
      try {
        const orders = await (await fetch('/api/orders')).json()
        // New vs returning
        const counts = {}
        orders.forEach(o => {
          counts[o.phone] = (counts[o.phone] || 0) + 1
        })
        let dynNew = 0, dynReturning = 0
        Object.values(counts).forEach(c => {
          c === 1 ? dynNew++ : dynReturning++
        })

        // Dynamic AOV
        let dynRevenue = 0, dynGoats = 0
        await Promise.all(orders.map(async o => {
          const ord = await (await fetch(`/api/orders/${o.tracking}`)).json()
          ord.cart.forEach(i => {
            dynGoats   += i.quantity
            dynRevenue += i.quantity * i.price
          })
        }))

        setTotalCustomers(baselineCustomers + Object.keys(counts).length)
        setNewCustomers(baselineNewCustomers + dynNew)
        setReturningCustomers(baselineReturningCustomers + dynReturning)
        setAvgOrderValue(
          Math.round(
            (baselineRevenue + dynRevenue) /
            (baselineGoats + dynGoats || 1)
          )
        )
      } catch (err) {
        console.error('Error loading customer metrics:', err)
      } finally {
        setLoading(false)
      }
    }

    fetchCustomerMetrics()
  }, [])

  // Poll funnel counts every 10s
  useEffect(() => {
    let iv
    async function fetchFunnel() {
      try {
        const data = await (await fetch('/api/analytics/funnel')).json()
        setFunnelMetrics(data)
      } catch (err) {
        console.error('Error fetching funnel metrics:', err)
      }
    }
    fetchFunnel()
    iv = setInterval(fetchFunnel, 10000)
    return () => clearInterval(iv)
  }, [])

  // Prepare funnel chart data
  const { visits, addToCart, checkouts, purchases } = funnelMetrics
  const funnelData = [
    { name: 'Visits',      value: visits    },
    { name: 'Add to Cart', value: addToCart },
    { name: 'Checkouts',   value: checkouts },
    { name: 'Purchases',   value: purchases }
  ]
  const COLORS = ['#38a169', '#0d6efd', '#6610f2', '#ff8042']

  // HTML→Canvas helper
  const downloadCard = async (ref, filename, setSnap) => {
    setSnap(true)
    const card = ref.current
    if (card) {
      // force tooltip
      const wrapper = card.querySelector('.recharts-wrapper')
      if (wrapper) {
        const rect = wrapper.getBoundingClientRect()
        wrapper.dispatchEvent(new MouseEvent('mousemove', {
          clientX: rect.left + rect.width/2,
          clientY: rect.top + rect.height/2,
          bubbles: true
        }))
        await new Promise(r => setTimeout(r, 200))
      }
      const canvas = await html2canvas(card, { backgroundColor: '#fff' })
      const url = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
    }
    setSnap(false)
  }

  return (
    <>
      <Head>
        <title>Customer Insights • EfarmerKE</title>
        {/* Bootstrap & Icons */}
        <link
          href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css"
          rel="stylesheet"
        />
        <link
          href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.10.5/font/bootstrap-icons.css"
          rel="stylesheet"
        />
      </Head>

      <nav className="navbar navbar-dark" style={{ backgroundColor: '#001f3f' }}>
        <div className="container-fluid">
          <Link href="/admin">
            <a className="navbar-brand text-white">EfarmerKE Admin</a>
          </Link>
        </div>
      </nav>

      <main className="container py-5">
        <h2 className="mb-4 text-primary">Customer Insights</h2>

        {loading ? (
          <div className="text-center">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading…</span>
            </div>
          </div>
        ) : (
          <>
            {/* Summary Download */}
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="mb-0">Overview</h5>
              <button
                className="btn btn-sm btn-outline-primary"
                disabled={snapSummary}
                onClick={() => downloadCard(summaryRef, 'customer-summary.png', setSnapSummary)}
              >
                {snapSummary
                  ? <span className="spinner-border spinner-border-sm" />
                  : <i className="bi bi-download" />
                } Download Summary
              </button>
            </div>

            {/* Summary Cards */}
            <div ref={summaryRef} className="row g-4 mb-5">
              <div className="col-md-3">
                <div className="card border-primary shadow-sm hover-lift h-100">
                  <div className="card-body text-center">
                    <h5 className="card-title">Total Customers</h5>
                    <p className="display-6">{totalCustomers.toLocaleString()}</p>
                  </div>
                </div>
              </div>
              <div className="col-md-3">
                <div className="card border-success shadow-sm hover-lift h-100">
                  <div className="card-body text-center">
                    <h5 className="card-title">New Customers</h5>
                    <p className="display-6">{newCustomers.toLocaleString()}</p>
                  </div>
                </div>
              </div>
              <div className="col-md-3">
                <div className="card border-warning shadow-sm hover-lift h-100">
                  <div className="card-body text-center">
                    <h5 className="card-title">Returning Customers</h5>
                    <p className="display-6">{returningCustomers.toLocaleString()}</p>
                  </div>
                </div>
              </div>
              <div className="col-md-3">
                <div className="card border-info shadow-sm hover-lift h-100">
                  <div className="card-body text-center">
                    <h5 className="card-title">Avg. Order Value</h5>
                    <p className="display-6">
                      KSH {avgOrderValue.toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Charts */}
            <div className="row gy-5">
              {/* Pie Chart */}
              <div className="col-md-6">
                <div className="card p-3 shadow-sm hover-lift" ref={pieCardRef}>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <h5 className="mb-0">New vs. Returning</h5>
                    <button
                      className="btn btn-sm btn-outline-primary"
                      disabled={snapPie}
                      onClick={() => downloadCard(pieCardRef, 'new-vs-returning.png', setSnapPie)}
                    >
                      {snapPie
                        ? <span className="spinner-border spinner-border-sm" />
                        : <i className="bi bi-download" />
                      }
                    </button>
                  </div>
                  <ResponsiveContainer width="100%" height={250}>
                    <PieChart>
                      <Pie
                        data={[
                          { name: 'New', value: newCustomers },
                          { name: 'Returning', value: returningCustomers }
                        ]}
                        dataKey="value"
                        nameKey="name"
                        outerRadius={80}
                        label
                      >
                        <Cell fill={COLORS[0]} />
                        <Cell fill={COLORS[1]} />
                      </Pie>
                      <Legend verticalAlign="bottom" />
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Funnel Chart */}
              <div className="col-md-6">
                <div className="card p-3 shadow-sm hover-lift" ref={funnelCardRef}>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <h5 className="mb-0">Conversion Funnel</h5>
                    <button
                      className="btn btn-sm btn-outline-primary"
                      disabled={snapFunnel}
                      onClick={() => downloadCard(funnelCardRef, 'conversion-funnel.png', setSnapFunnel)}
                    >
                      {snapFunnel
                        ? <span className="spinner-border spinner-border-sm" />
                        : <i className="bi bi-download" />
                      }
                    </button>
                  </div>
                  <ResponsiveContainer width="100%" height={250}>
                    <FunnelChart>
                      <Tooltip />
                      <Funnel data={funnelData} dataKey="value" isAnimationActive>
                        <LabelList dataKey="name" position="inside" fill="#fff" stroke="none" />
                        <LabelList dataKey="value" position="right" fill="#000" stroke="none" />
                      </Funnel>
                    </FunnelChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      <footer className="text-center py-3" style={{ backgroundColor: '#001f3f' }}>
        <p className="mb-0 text-white">© 2025 EfarmerKE</p>
      </footer>

      <style jsx>{`
        .hover-lift {
          transition: transform .2s, box-shadow .2s;
        }
        .hover-lift:hover {
          transform: translateY(-4px);
          box-shadow: 0 8px 20px rgba(0,0,0,0.15);
        }
      `}</style>
    </>
  )
}
