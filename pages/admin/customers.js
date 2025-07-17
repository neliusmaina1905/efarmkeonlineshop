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
  const baselineGoats            = +process.env.NEXT_PUBLIC_BASELINE_GOATS           || 0
  const baselineRevenue          = +process.env.NEXT_PUBLIC_BASELINE_REVENUE         || 0
  const baselineCustomers        = +process.env.NEXT_PUBLIC_BASELINE_CUSTOMERS       || 0
  const baselineNewCustomers     = +process.env.NEXT_PUBLIC_BASELINE_NEW_CUSTOMERS   || 0
  const baselineReturningCustomers =
    +process.env.NEXT_PUBLIC_BASELINE_RETURNING_CUSTOMERS || 0

  // dynamic summary
  const [ loading, setLoading ]             = useState(true)
  const [ totalCustomers, setTotalCustomers ]   = useState(baselineCustomers)
  const [ newCustomers, setNewCustomers ]       = useState(baselineNewCustomers)
  const [ returningCustomers, setReturningCustomers ] =
    useState(baselineReturningCustomers)
  const [ avgOrderValue, setAvgOrderValue ]     = useState(
    baselineGoats > 0
      ? Math.round(baselineRevenue / baselineGoats)
      : 0
  )

  // dynamic funnel
  const [ funnelCounts, setFunnelCounts ] = useState({
    visits:      10000,
    addToCart:   6000,
    checkouts:   4000,
    purchases:   baselineGoats // placeholder
  })

  // snapshot flags & refs
  const [ snapSummary, setSnapSummary ] = useState(false)
  const [ snapPie, setSnapPie ]         = useState(false)
  const [ snapFunnel, setSnapFunnel ]   = useState(false)
  const summaryRef   = useRef()
  const pieCardRef   = useRef()
  const funnelCardRef = useRef()

  // fetch summary metrics once
  useEffect(() => {
    async function fetchSummary() {
      try {
        const res = await fetch('/api/orders')
        const orders = await res.json()

        // new vs returning
        const byPhone = {}
        orders.forEach(o => {
          byPhone[o.phone] = (byPhone[o.phone] || 0) + 1
        })
        let dynNew = 0, dynReturning = 0
        Object.values(byPhone).forEach(c =>
          c === 1 ? dynNew++ : dynReturning++
        )

        // AOV
        let dynGoats = 0, dynRevenue = 0
        await Promise.all(
          orders.map(async o => {
            const r = await fetch(`/api/orders/${o.tracking}`)
            const order = await r.json()
            order.cart.forEach(i => {
              dynGoats    += i.quantity
              dynRevenue  += i.quantity * i.price
            })
          })
        )

        setTotalCustomers(       baselineCustomers + Object.keys(byPhone).length)
        setNewCustomers(         baselineNewCustomers + dynNew)
        setReturningCustomers(   baselineReturningCustomers + dynReturning)
        setAvgOrderValue(Math.round(
          (baselineRevenue + dynRevenue) /
          (baselineGoats + dynGoats || 1)
        ))
      } catch (e) {
        console.error(e)
      } finally {
        setLoading(false)
      }
    }
    fetchSummary()
  }, [])

  // fetch funnel metrics every 10s
  useEffect(() => {
    let iv
    async function fetchFunnel() {
      try {
        const res = await fetch('/api/analytics/funnel')
        if (!res.ok) throw new Error(res.statusText)
        const data = await res.json()
        setFunnelCounts({
          visits:    data.visits,
          addToCart: data.addToCart,
          checkouts: data.checkouts,
          purchases: data.purchases
        })
      } catch (e) {
        console.error('funnel fetch failed:', e)
      }
    }
    fetchFunnel()
    iv = setInterval(fetchFunnel, 10_000)
    return () => clearInterval(iv)
  }, [])

  // build funnelData for recharts
  const funnelData = [
    { name: 'Visits',      value: funnelCounts.visits },
    { name: 'Add to Cart', value: funnelCounts.addToCart },
    { name: 'Checkouts',   value: funnelCounts.checkouts },
    { name: 'Purchases',   value: funnelCounts.purchases },
  ]
  const COLORS = ['#38a169', '#0d6efd', '#6610f2', '#ff8042']

  // helper to snapshot & download
  const downloadCard = async (ref, filename, setSnap) => {
    setSnap(true)
    const card = ref.current
    if (card) {
      const wrapper = card.querySelector('.recharts-wrapper')
      if (wrapper) {
        const r = wrapper.getBoundingClientRect()
        wrapper.dispatchEvent(new MouseEvent('mousemove', {
          clientX: r.left + r.width/2,
          clientY: r.top + r.height/2,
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
          <Link href="/admin" className="navbar-brand text-white">
            EfarmerKE Admin
          </Link>
        </div>
      </nav>

      <main className="container py-5">
        <h2 className="mb-4 text-primary">Customer Insights</h2>

        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status" />
          </div>
        ) : (
          <>
            {/* Overview & download */}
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
                }&nbsp;Download
              </button>
            </div>

            <div ref={summaryRef} className="row g-4 mb-5">
              {/* ... same summary cards ... */}
            </div>

            <div className="row gy-5">
              {/* Pie chart */}
              <div className="col-md-6">
                <div className="card p-3 shadow-sm hover-lift" ref={pieCardRef}>
                  {/* ... pie download & chart ... */}
                </div>
              </div>

              {/* Funnel chart */}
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
                        <LabelList dataKey="name"   position="inside" fill="#fff" stroke="none" />
                        <LabelList dataKey="value"  position="right"  fill="#000" stroke="none" />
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
