// pages/admin/overview.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useRef } from 'react'
import html2canvas from 'html2canvas'

export default function AdminOverview() {
  // Baseline (legacy) sales & revenue from env
  const baselineGoats = parseInt(process.env.NEXT_PUBLIC_BASELINE_GOATS || '0', 10)
  const baselineRevenue = parseInt(process.env.NEXT_PUBLIC_BASELINE_REVENUE || '0', 10)

  const [loading, setLoading] = useState(true)
  const [dynamicGoats, setDynamicGoats] = useState(0)
  const [dynamicRevenue, setDynamicRevenue] = useState(0)

  // Snapshot flag
  const [snapOverview, setSnapOverview] = useState(false)
  // Ref for the overview cards
  const overviewRef = useRef(null)

  useEffect(() => {
    async function fetchMetrics() {
      try {
        // 1) Get summary of all orders
        const summaryRes = await fetch('/api/orders')
        const summary = await summaryRes.json()

        // 2) For each order, fetch full details
        let goats = 0
        let revenue = 0
        await Promise.all(
          summary.map(async (o) => {
            const res = await fetch(`/api/orders/${o.tracking}`)
            const order = await res.json()
            order.cart.forEach(item => {
              goats += item.quantity
              revenue += item.price * item.quantity
            })
          })
        )

        setDynamicGoats(goats)
        setDynamicRevenue(revenue)
      } catch (err) {
        console.error('Failed to load overview metrics', err)
      } finally {
        setLoading(false)
      }
    }
    fetchMetrics()
  }, [])

  // Combine legacy + dynamic
  const totalGoats = baselineGoats + dynamicGoats
  const totalRevenue = baselineRevenue + dynamicRevenue
  const salesTarget = 100000
  const avgPrice = totalGoats > 0 ? Math.round(totalRevenue / totalGoats) : 0

  // download helper
  const downloadOverview = async () => {
    setSnapOverview(true)
    const container = overviewRef.current
    if (container) {
      const canvas = await html2canvas(container, { backgroundColor: '#fff' })
      const url = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = url
      a.download = 'overview-summary.png'
      a.click()
    }
    setSnapOverview(false)
  }

  return (
    <>
      <Head>
        <title>Admin Overview • EfarmerKE</title>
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
          <Link href="/admin" className="navbar-brand text-white">
            EfarmerKE Admin
          </Link>
        </div>
      </nav>

      <main className="container py-5">
        <h2 className="mb-4 text-primary">Overview</h2>

        {loading ? (
          <div className="text-center">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        ) : (
          <>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="mb-0">Summary</h5>
              <button
                className="btn btn-sm btn-outline-primary"
                disabled={snapOverview}
                onClick={downloadOverview}
              >
                {snapOverview
                  ? <span className="spinner-border spinner-border-sm" />
                  : <i className="bi bi-download" />
                }&nbsp;Download Summary
              </button>
            </div>

            <div ref={overviewRef} className="row g-4">
              <div className="col-md-3">
                <div className="card border-success h-100">
                  <div className="card-body text-center">
                    <h5 className="card-title">Goats Sold</h5>
                    <p className="display-6">{totalGoats.toLocaleString()}</p>
                  </div>
                </div>
              </div>

              <div className="col-md-3">
                <div className="card border-info h-100">
                  <div className="card-body text-center">
                    <h5 className="card-title">Avg. Price</h5>
                    <p className="display-6">KSH {avgPrice.toLocaleString()}</p>
                  </div>
                </div>
              </div>

              <div className="col-md-3">
                <div className="card border-primary h-100">
                  <div className="card-body text-center">
                    <h5 className="card-title">Turnover</h5>
                    <p className="display-6">KSH {totalRevenue.toLocaleString()}</p>
                  </div>
                </div>
              </div>

              <div className="col-md-3">
                <div className="card border-warning h-100">
                  <div className="card-body text-center">
                    <h5 className="card-title">Sales Target</h5>
                    <p className="display-6">{salesTarget.toLocaleString()}</p>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      <footer className="text-center py-3" style={{ backgroundColor: '#001f3f' }}>
        <p className="mb-0 text-white">© 2025 EfarmerKE</p>
      </footer>
    </>
  )
}
