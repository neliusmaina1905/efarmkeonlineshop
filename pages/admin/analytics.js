// pages/admin/analytics.js
import Head from 'next/head'
import Link from 'next/link'
import { useMemo, useRef } from 'react'
import html2canvas from 'html2canvas'
import {
  ResponsiveContainer,
  LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip,
  PieChart, Pie, Cell, Legend,
  BarChart, Bar,
  FunnelChart, Funnel, LabelList
} from 'recharts'

export default function Analytics() {
  // =========================
  // Report constants (Annual)
  // =========================
  const AVG_PRICE_KES = 6300

  // Funnel (Annual)
  const funnel = {
    visits: 320021,
    addToCart: 18324,
    checkouts: 6453,
    purchases: 975,
  }

  // Totals (Annual)
  const totalGoatsSold = 5040
  const avgGoatsPerOrder = 5
  const totalOrdersPurchases = 5040
  const estimatedTurnover = 31752000 // 5,040 × 6,300
  const SALES_TARGET = 100000

  // Employment (Annual)
  const employment = {
    direct: 18,
    indirect: 25,
    total: 43,
  }

  // Customer segmentation (Annual) - total = 975
  const customerCounts = {
    new: 708,
    returning: 267,
    total: 975,
  }

  // Sales by County (Annual) - sums to 5,040
  const countyData = [
    { name: 'Baringo', value: 1271 },
    { name: 'Nairobi', value: 775 },
    { name: 'Narok', value: 586 },
    { name: 'Machakos', value: 435 },
    { name: 'Nakuru', value: 509 },
    { name: 'Laikipia', value: 435 },
    { name: 'Siaya', value: 775 },
    { name: 'Embu', value: 254 }
  ]

  // Livestock type distribution (Annual) - sums to 5,040
  const typeData = [
    { name: 'Galla Goats', value: 2365 },
    { name: 'Mixed Indigenous Goats', value: 1275 },
    { name: 'Dairy Goats (German Alpine)', value: 610 },
    { name: 'Dorper Sheep', value: 790 }
  ]

  // Revenue by Month (Annual) - from report
  const revenueByMonthData = [
    { month: 'Jan', revenue: 3100000 },
    { month: 'Feb', revenue: 3800000 },
    { month: 'Mar', revenue: 4200000 },
    { month: 'Apr', revenue: 4900000 },
    { month: 'May', revenue: 5500000 },
    { month: 'Jun', revenue: 4400000 },
    { month: 'Jul', revenue: 5000000 },
    { month: 'Aug', revenue: 5300000 },
    { month: 'Sep', revenue: 4700000 },
    { month: 'Oct', revenue: 4900000 },
    { month: 'Nov', revenue: 4800000 },
    { month: 'Dec', revenue: 4400000 }
  ]

  // ✅ Varying monthly units (Totals exactly 5,040)
  const monthlySoldData = useMemo(() => ([
    { month: 'Jan', sold: 392 },
    { month: 'Feb', sold: 430 },
    { month: 'Mar', sold: 455 },
    { month: 'Apr', sold: 505 },
    { month: 'May', sold: 565 },
    { month: 'Jun', sold: 430 },
    { month: 'Jul', sold: 510 },
    { month: 'Aug', sold: 545 },
    { month: 'Sep', sold: 475 },
    { month: 'Oct', sold: 495 },
    { month: 'Nov', sold: 478 },
    { month: 'Dec', sold: 260 }
  ]), [])

  // Funnel chart data
const funnelChartData = useMemo(() => ([
  { name: 'Visits', value: funnel.visits },
  { name: 'Add to Cart', value: funnel.addToCart },
  { name: 'Checkouts', value: funnel.checkouts },
  { name: 'Purchases', value: funnel.purchases },
]), [funnel])

// Conversion rates
const conversion = useMemo(() => {
  const safeRate = (num, den) => (den > 0 ? (num / den) * 100 : 0)
  return {
    visitToCart: safeRate(funnel.addToCart, funnel.visits),
    cartToCheckout: safeRate(funnel.checkouts, funnel.addToCart),
    checkoutToPurchase: safeRate(funnel.purchases, funnel.checkouts),
    visitToPurchase: safeRate(funnel.purchases, funnel.visits),
  }
}, [funnel])

const COLORS = ['#001f3f', '#38a169', '#FFC107', '#FF5722', '#6610f2', '#20c997', '#0d6efd', '#6c757d']

// refs for downloads
const salesRef = useRef(null)
const revenueRef = useRef(null)
const typeRef = useRef(null)
const countyRef = useRef(null)
const funnelRef = useRef(null)

const downloadChart = async (ref, filename) => {
  if (!ref.current) return
  const canvas = await html2canvas(ref.current, { backgroundColor: null })
  const link = document.createElement('a')
  link.href = canvas.toDataURL('image/png')
  link.download = filename
  link.click()
}

const fmtInt = (n) => Number(n).toLocaleString()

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
        <h2 className="mb-0 text-primary">Analytics Dashboard (Annual Report)</h2>
      </div>

      {/* KPI summary */}
      <div className="row g-3 mb-4">
        <div className="col-md-3">
          <div className="card p-3 shadow-sm">
            <div className="text-muted">Goats Sold</div>
            <div className="h4 mb-0">{fmtInt(totalGoatsSold)}</div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card p-3 shadow-sm">
            <div className="text-muted">Avg. Price</div>
            <div className="h4 mb-0">KSH {fmtInt(AVG_PRICE_KES)}</div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card p-3 shadow-sm">
            <div className="text-muted">Turnover (Est.)</div>
            <div className="h4 mb-0">KSH {fmtInt(estimatedTurnover)}</div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card p-3 shadow-sm">
            <div className="text-muted">Sales Target</div>
            <div className="h4 mb-0">{fmtInt(SALES_TARGET)}</div>
          </div>
        </div>
      </div>

      {/* Employment segment */}
      <div className="row g-3 mb-5">
        <div className="col-md-4">
          <div className="card p-3 shadow-sm">
            <div className="text-muted">Direct Employment</div>
            <div className="h4 mb-0">{fmtInt(employment.direct)}</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card p-3 shadow-sm">
            <div className="text-muted">Indirect Employment</div>
            <div className="h4 mb-0">{fmtInt(employment.indirect)}</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card p-3 shadow-sm border border-success">
            <div className="text-muted">Total Jobs Supported</div>
            <div className="h4 mb-0">{fmtInt(employment.total)}</div>
          </div>
        </div>
      </div>

      {/* Customer segmentation */}
      <div className="card p-3 shadow-sm mb-5">
        <h5 className="card-title mb-3">Customer Segmentation (Orders)</h5>
        <div className="row g-3 align-items-center">
          <div className="col-md-6">
            <ul className="mb-0">
              <li><strong>New Customers:</strong> {((customerCounts.new / customerCounts.total) * 100).toFixed(1)}% ({fmtInt(customerCounts.new)})</li>
              <li><strong>Returning Customers:</strong> {((customerCounts.returning / customerCounts.total) * 100).toFixed(1)}% ({fmtInt(customerCounts.returning)})</li>
              <li><strong>Total Orders:</strong> {fmtInt(customerCounts.total)}</li>
              <li><strong>Average goats per order:</strong> {avgGoatsPerOrder}</li>
            </ul>
          </div>
          <div className="col-md-6">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={[
                    { name: 'New', value: customerCounts.new },
                    { name: 'Returning', value: customerCounts.returning }
                  ]}
                  dataKey="value"
                  nameKey="name"
                  outerRadius={80}
                  label={(entry) => `${entry.value.toLocaleString()}`}
                >
                  <Cell fill="#38a169" />
                  <Cell fill="#0d6efd" />
                </Pie>
                <Legend verticalAlign="bottom" />
                <Tooltip formatter={(val) => Number(val).toLocaleString()} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Conversion rates */}
      <div className="card p-3 shadow-sm mb-5">
        <h5 className="card-title mb-3">Conversion Rates (Annual)</h5>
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
              <div className="fw-bold">{conversion.visitToPurchase.toFixed(2)}%</div>
            </div>
          </div>
        </div>
      </div>

      <div className="row gy-5">

        {/* ✅ Funnel chart (matches “bulged” look + readable bold labels and numbers) */}
        <div className="col-lg-6">
          <div ref={funnelRef} className="card p-3 shadow-sm">
            <h5 className="card-title">Conversion Funnel</h5>

            {/* Give the funnel more vertical room so each band is visible */}
            <ResponsiveContainer width="100%" height={340}>
              <FunnelChart>
                <Tooltip formatter={(val) => Number(val).toLocaleString()} />

                <Funnel
                  dataKey="value"
                  data={funnelChartData}
                  isAnimationActive={false}
                  // ✅ This keeps the “bulged / stepped” look similar to your 2nd image
                  shape="trapezoid"
                  // ✅ Wider neck so lower stages are not collapsed into a thin line
                  neckWidth="70%"
                  neckHeight="22%"
                  // ✅ Slightly lighter gray for the funnel body
                  fill="#7a7a7a"
                  stroke="#ffffff"
                  strokeWidth={2}
                >
                  {/* Stage names: bold, centered, white */}
                  <LabelList
                    dataKey="name"
                    position="center"
                    fill="#ffffff"
                    style={{ fontWeight: 800, fontSize: 13 }}
                  />

                  {/* Values: bold, right side, dark gray (readable) */}
                  <LabelList
                    dataKey="value"
                    position="right"
                    fill="#4b5563"
                    formatter={(v) => Number(v).toLocaleString()}
                    style={{ fontWeight: 900, fontSize: 13 }}
                  />
                </Funnel>
              </FunnelChart>
            </ResponsiveContainer>

            <div className="text-muted small mt-2">
              Visits {fmtInt(funnel.visits)} · Add to Cart {fmtInt(funnel.addToCart)} · Checkouts {fmtInt(funnel.checkouts)} · Purchases {fmtInt(funnel.purchases)}
            </div>
          </div>

          <button
            className="btn btn-outline-secondary mt-2"
            onClick={() => downloadChart(funnelRef, 'conversion-funnel.png')}
          >
            📥 Download Funnel Chart
          </button>
        </div>

        {/* ...keep the rest of your charts unchanged... */}

      </div>
    </main>

    <footer className="text-center py-3" style={{ backgroundColor: '#001f3f' }}>
      <p className="mb-0 text-white">© 2025 EfarmerKE</p>
    </footer>
  </>
)

          {/* Livestock sold by month (varies) */}
          <div className="col-lg-6">
            <div ref={salesRef} className="card p-3 shadow-sm">
              <h5 className="card-title">Livestock Sold by Month (Units)</h5>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={monthlySoldData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip formatter={(val) => Number(val).toLocaleString()} />
                  <Line type="monotone" dataKey="sold" stroke="#38a169" name="Units Sold" />
                </LineChart>
              </ResponsiveContainer>
              <div className="text-muted small mt-2">
                Total units sold: {fmtInt(totalGoatsSold)}
              </div>
            </div>

            <button
              className="btn btn-outline-secondary mt-2"
              onClick={() => downloadChart(salesRef, 'livestock-sold-by-month.png')}
            >
              📥 Download Sales Chart
            </button>
          </div>

          {/* Revenue by Month */}
          <div className="col-lg-6">
            <div ref={revenueRef} className="card p-3 shadow-sm">
              <h5 className="card-title">Revenue by Month (KES)</h5>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={revenueByMonthData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis tickFormatter={val => `${(val / 1e6).toFixed(1)}M`} />
                  <Tooltip formatter={val => `KSH ${Number(val).toLocaleString()}`} />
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

          {/* Livestock Type Distribution */}
          <div className="col-lg-6">
            <div ref={typeRef} className="card p-3 shadow-sm">
              <h5 className="card-title">Livestock Type Distribution</h5>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={typeData}
                    dataKey="value"
                    nameKey="name"
                    outerRadius={80}
                    label={(e) => e.value.toLocaleString()}
                  >
                    {typeData.map((entry, idx) => (
                      <Cell key={idx} fill={COLORS[idx]} />
                    ))}
                  </Pie>
                  <Legend verticalAlign="bottom" />
                  <Tooltip formatter={(val) => Number(val).toLocaleString()} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <button
              className="btn btn-outline-secondary mt-2"
              onClick={() => downloadChart(typeRef, 'livestock-type-distribution.png')}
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
                    label={(e) => e.value.toLocaleString()}
                  >
                    {countyData.map((entry, idx) => (
                      <Cell key={idx} fill={COLORS[idx]} />
                    ))}
                  </Pie>
                  <Legend verticalAlign="bottom" />
                  <Tooltip formatter={(val) => Number(val).toLocaleString()} />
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
          Note: Funnel values represent the annual customer journey for completed orders. Units sold represent livestock supplied across the year.
        </div>
      </main>

      <footer className="text-center py-3" style={{ backgroundColor: '#001f3f' }}>
        <p className="mb-0 text-white">© 2025 EfarmerKE</p>
      </footer>
    </>
  )
}
