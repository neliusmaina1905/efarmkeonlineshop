// pages/admin/analytics.js
import Head from 'next/head'
import Link from 'next/link'
import { useRef } from 'react'
import html2canvas from 'html2canvas'
import {
  ResponsiveContainer,
  LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip,
  PieChart, Pie, Cell, Legend,
  BarChart, Bar
} from 'recharts'

export default function Analytics() {
  // Monthly sales data (Jan–Jun)
  const monthlyData = [
    { month: 'Jan', sold: 500, revenue: 500 * 6300 },
    { month: 'Feb', sold: 600, revenue: 600 * 6300 },
    { month: 'Mar', sold: 700, revenue: 700 * 6300 },
    { month: 'Apr', sold: 800, revenue: 800 * 6300 },
    { month: 'May', sold: 900, revenue: 900 * 6300 },
    { month: 'Jun', sold: 700, revenue: 700 * 6300 }
  ]
  const monthlyTarget = 700 // goats per month (4200 total / 6)

  // Goat type distribution
  const typeData = [
    { name: 'Galla Goats', value: 2400 },
    { name: 'Mixed Indigenous', value: 1200 },
    { name: 'Dairy (German Alpine)', value: 400 },
    { name: 'Dorper Sheep', value: 200 }
  ]

  // Sales by county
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
        <h2 className="mb-4 text-primary">Analytics Dashboard</h2>
        <div className="row gy-5">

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
                  <Line type="monotone" dataKey="sold" stroke="#38a169" name="Sold" />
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
              <h5 className="card-title">Revenue by Month (KES)</h5>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={monthlyData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis tickFormatter={val => `${(val/1e6).toFixed(1)}M`} />
                  <Tooltip formatter={val => val.toLocaleString()} />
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
      </main>

      <footer className="text-center py-3" style={{ backgroundColor: '#001f3f' }}>
        <p className="mb-0 text-white">© 2025 EfarmerKE</p>
      </footer>
    </>
  )
}
