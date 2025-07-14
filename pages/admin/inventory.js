// pages/admin/inventory.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'

export default function AdminInventory() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const LOW_STOCK_THRESHOLD = 10  // alert threshold

  useEffect(() => {
    async function loadProducts() {
      try {
        const res = await fetch('/api/products')
        const data = await res.json()
        setProducts(data)
      } catch (err) {
        console.error('Error loading products:', err)
      } finally {
        setLoading(false)
      }
    }
    loadProducts()
  }, [])

  const lowStockCount = products.filter(p => (p.stock || 0) < LOW_STOCK_THRESHOLD).length

  return (
    <>
      <Head>
        <title>Admin Inventory • EfarmerKE</title>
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
          <Link href="/admin/inventory" className="btn btn-sm btn-light">
            Refresh
          </Link>
        </div>
      </nav>

      <main className="container py-5">
        <h2 className="mb-4 text-primary">Inventory & Stock Alerts</h2>

        {loading ? (
          <div className="text-center">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-4">
              <span className="badge bg-danger">
                {lowStockCount} item{lowStockCount !== 1 && 's'} low in stock
              </span>
            </div>

            <div className="table-responsive">
              <table className="table table-striped align-middle">
                <thead className="table-dark">
                  <tr>
                    <th>Product</th>
                    <th>Stock</th>
                    <th>Threshold</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map(prod => {
                    const stock = prod.stock || 0
                    const low = stock < LOW_STOCK_THRESHOLD
                    return (
                      <tr key={prod._id} className={low ? 'table-warning' : ''}>
                        <td>{prod.name}</td>
                        <td>{stock}</td>
                        <td>{LOW_STOCK_THRESHOLD}</td>
                        <td>
                          {low ? (
                            <button className="btn btn-sm btn-danger">
                              Restock
                            </button>
                          ) : (
                            <span className="text-success">OK</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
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
