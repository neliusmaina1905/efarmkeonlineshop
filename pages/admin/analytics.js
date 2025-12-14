// pages/admin/analytics.js
import Head from 'next/head'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import html2canvas from 'html2canvas'
import {
  ResponsiveContainer,
  LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip,
  PieChart, Pie, Cell, Legend,
  BarChart, Bar
} from 'recharts'

export default function Analytics() {
  // ====== NEW: live funnel stats from DB ======
  const [funnel, setFunnel] = useState({
    visits: 0,
    addToCart: 0,
    checkouts: 0,
    purchases: 0,
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  // If you want “Revenue by Month” to be meaningful without orders,
  // we estimate revenue = purchases * AVG_PRICE_KES.
  const AVG_PRICE_KES = 6300

  useEffect(() => {
    fetchFunnel()
  }, [])

  async function fetchFunnel() {
    setLoading(true)
    setLoadError(null)

    try {
      const res = await fetch(`/api/analytics?ts=${Date.now()}`)
      if (!res.ok) {
        const txt = await res.text()
        throw new Error(txt || 'Failed to load analytics')
      }
      const data = await res.json()

      setFunnel({
        visits: Number(data?.visits ?? 0),
        addToCart: Number(data?.addToCart ?? 0),
        checkouts: Number(data?.checkouts ?? 0),
        purchases: Number(data?.purchases ?? 0),
      })
    } catch (err) {
      console.error(err)
      setLoadError(err.message || 'Failed to load analytics')
    } finally {
      setLoading(false)
    }
  }

  // ====== NEW: derived funnel chart + conversion rates ======
  const funnelData = useMemo(() => ([
    { stage: 'Visits', value: funnel.visits },
    { stage: 'Add to Cart', value: funnel.addToCart },
    { stage: 'Checkouts', value: funnel.checkouts },
    { stage: 'Purchases', value: funnel.purchases },
  ]), [funnel])

  const conversion = useMemo(() => {
    const safeRate = (num, den) => (den > 0 ? (num / den) * 100 : 0)
    return {
      visitToCart: safeRate(funnel.addToCart, funnel.visits),
      cartToCheckout: safeRate(funnel.checkouts, funnel.addToCart),
      checkoutToPurchase: safeRate(funnel.purchases, funnel.checkouts),
      visitToPurchase: safeRate(funnel.purchases, funnel.visits),
    }
  }, [funnel])

  // ====== Keep your “Monthly” charts but base them on purchases for now ======
  // Simple split across 6 months (until you add Orders-by-date)
  const monthlyTarget = 700 // goats per month (example target)

  const monthlyData = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
    const perMonth = Math.round((funnel.purchases || 0) / months.length)

    return months.map((m) => ({
      month: m,
      sold: perMonth,
      revenue: perMonth * AVG_PRICE_KES,
    }))
  }, [funnel.purchases])

  // Goat type distribution (still static until you wire real data)
  const typeData = [
    { name: 'Galla Goats', value: 2400 },
    { name: 'Mixed Indigenous', value: 1200 },
    { name: 'Dairy (German Alpine)', value: 400 },
    { name: 'Dorper Sheep', value: 200 }
  ]

  // Sales by county (still static until you wire real data)
  const countyData = [
    { name: 'Baringo', value: 1680 },
    { name: 'Narok', value: 420 },
    { name: 'Nairobi', value: 630 },
    { name: 'Embu', value: 210 },
    { name: 'Laikipia', value: 336 },
    { name: 'Machakos', value: 294 },
    { name: 'Nakuru', value: 420 },
    { name: 'Siaya', value: 240 }
  ]

  const COLORS = ['#001f3f', '#38a169', '#FFC107', '#FF5722', '#6610f2', '#20c997', '#0d6efd', '#6c757d']

  // refs for each chart container
  const salesRef   = useRef(null)
  const revenueRef = useRef(null)
  const typeRef    = useRef(null)
  const countyRef  = useRef(null)
  const funnelRef  = useRef(null)

  // helper to snapshot & download
  const downloadChart = async (ref, filename) => {
    if (!ref.current) return
    const canvas = await html2canvas(ref.current, { backgroundColor: null })
    const link = document.createElement('a')
    link.href = canvas.toDataURL('image/png')
    link.download = filename
    link.click()
  }

  return (
    <>
      <Head>
        <title>Admin Analytics • EfarmerKE</title>
        <link
          href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css"
          rel="stylesheet"
        />
      </Head>

      <nav className="navbar navbar-dark" style={{ backgroundColor: '#001f3f' }}>
        <div className="container-fluid">
          <Link href="/admin" className="navbar-brand text-white">
            EfarmerKE Admin
          </Link>
        </div>
      </nav>

      <main className="container py-5">
        <div className="d-flex align-items-center justify-content-between mb-3">
          <h2 className="mb-0 text-primary">Analytics Dashboard</h2>
          <button
            className="btn btn-outline-primary"
            onClick={fetchFunnel}
            disabled={loading}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        {loadError ? (
          <div className="alert alert-danger">
            {loadError}
          </div>
        ) : null}

        {/* NEW: KPI summary */}
        <div className="row g-3 mb-4">
          <div className="col-md-3">
            <div className="card p-3 shadow-sm">
              <div className="text-muted">Visits</div>
              <div className="h4 mb-0">{funnel.visits.toLocaleString()}</div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card p-3 shadow-sm">
              <div className="text-muted">Add to Cart</div>
              <div className="h4 mb-0">{funnel.addToCart.toLocaleString()}</div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card p-3 shadow-sm">
              <div className="text-muted">Checkouts</div>
              <div className="h4 mb-0">{funnel.checkouts.toLocaleString()}</div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card p-3 shadow-sm">
              <div className="text-muted">Purchases</div>
              <div className="h4 mb-0">{funnel.purchases.toLocaleString()}</div>
            </div>
          </div>
        </div>

        {/* NEW: Conversion rates */}
        <div className="card p-3 shadow-sm mb-5">
          <h5 className="card-title mb-3">Conversion Rates</h5>
          <div className="row g-3">
            <div className="col-md-3">
              <div className="p-2 border rounded">
                <div className="text-muted small">Visit → Cart</div>
                <div className="fw-bold">{conversion.visitToCart.toFixed(1)}%</div>
              </div>
            </div>
            <div className="col-md-3">
              <div className="p-2 border rounded">
                <div className="text-muted small">Cart → Checkout</div>
                <div className="fw-bold">{conversion.cartToCheckout.toFixed(1)}%</div>
              </div>
            </div>
            <div className="col-md-3">
              <div className="p-2 border rounded">
                <div className="text-muted small">Checkout → Purchase</div>
                <div className="fw-bold">{conversion.checkoutToPurchase.toFixed(1)}%</div>
              </div>
            </div>
            <div className="col-md-3">
              <div className="p-2 border rounded">
                <div className="text-muted small">Visit → Purchase</div>
                <div className="fw-bold">{conversion.visitToPurchase.toFixed(1)}%</div>
              </div>
            </div>
          </div>
        </div>

        <div className="row gy-5">

          {/* NEW: Funnel chart */}
          <div className="col-lg-6">
            <div ref={funnelRef} className="card p-3 shadow-sm">
              <h5 className="card-title">Funnel Overview (Live)</h5>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={funnelData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="stage" />
                  <YAxis />
                  <Tooltip formatter={(val) => Number(val).toLocaleString()} />
                  <Bar dataKey="value" fill="#0d6efd" name="Count" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <button
              className="btn btn-outline-secondary mt-2"
              onClick={() => downloadChart(funnelRef, 'funnel-overview.png')}
            >
              📥 Download Funnel Chart
            </button>
          </div>

          {/* Goat Sales vs. Target */}
          <div className="col-lg-6">
            <div ref={salesRef} className="card p-3 shadow-sm">
              <h5 className="card-title">Goat Sales vs. Target (Jan–Jun)</h5>
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={monthlyData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Line type="monotone" dataKey="sold" stroke="#38a169" name="Sold (est.)" />
                  <Line
                    type="monotone"
                    data={monthlyData.map(d => ({ ...d, target: monthlyTarget }))}
                    dataKey="target"
                    stroke="#001f3f"
                    name="Target"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <button
              className="btn btn-outline-secondary mt-2"
              onClick={() => downloadChart(salesRef, 'goat-sales-vs-target.png')}
            >
              📥 Download Sales Chart
            </button>
          </div>

          {/* Revenue by Month */}
          <div className="col-lg-6">
            <div ref={revenueRef} className="card p-3 shadow-sm">
              <h5 className="card-title">Revenue by Month (KES) (est.)</h5>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={monthlyData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis tickFormatter={val => `${(val/1e6).toFixed(1)}M`} />
                  <Tooltip formatter={val => Number(val).toLocaleString()} />
                  <Bar dataKey="revenue" fill="#20c997" name="Revenue" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <button
              className="btn btn-outline-secondary mt-2"
              onClick={() => downloadChart(revenueRef, 'revenue-by-month.png')}
            >
              📥 Download Revenue Chart
            </button>
          </div>

          {/* Goat Type Distribution */}
          <div className="col-lg-6">
            <div ref={typeRef} className="card p-3 shadow-sm">
              <h5 className="card-title">Goat Type Distribution</h5>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={typeData}
                    dataKey="value"
                    nameKey="name"
                    outerRadius={80}
                    label
                  >
                    {typeData.map((entry, idx) => (
                      <Cell key={idx} fill={COLORS[idx]} />
                    ))}
                  </Pie>
                  <Legend verticalAlign="bottom" />
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <button
              className="btn btn-outline-secondary mt-2"
              onClick={() => downloadChart(typeRef, 'goat-type-distribution.png')}
            >
              📥 Download Type Pie
            </button>
          </div>

          {/* Sales by County */}
          <div className="col-lg-6">
            <div ref={countyRef} className="card p-3 shadow-sm">
              <h5 className="card-title">Sales by County</h5>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={countyData}
                    dataKey="value"
                    nameKey="name"
                    outerRadius={80}
                    label
                  >
                    {countyData.map((entry, idx) => (
                      <Cell key={idx} fill={COLORS[idx]} />
                    ))}
                  </Pie>
                  <Legend verticalAlign="bottom" />
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <button
              className="btn btn-outline-secondary mt-2"
              onClick={() => downloadChart(countyRef, 'sales-by-county.png')}
            >
              📥 Download County Pie
            </button>
          </div>

        </div>

        <div className="text-muted small mt-4">
          Note: “Sold” and “Revenue” are estimates derived from total purchases until we connect real order history.
        </div>
      </main>

      <footer className="text-center py-3" style={{ backgroundColor: '#001f3f' }}>
        <p className="mb-0 text-white">© 2025 EfarmerKE</p>
      </footer>
    </>
  )
}
