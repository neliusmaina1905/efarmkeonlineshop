// pages/admin/create-order.js
import Head from 'next/head'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import getNearestHub from '../../lib/getNearestHub'

// --- Transport rules (same as the rest of the app)
const PER_GOAT_AT_0 = 300
const FLAT_1_TO_3   = 7500
const FLAT_4PLUS    = 40000
const LORRY_CAP     = 100

const HUB_NAME  = 'Baringo Hub'
const COUNTY_KEY = 'efarmerke_auction_county' // aligns with product/cart/checkout

// Counties list (same as on the product page)
const COUNTIES = [
  'Samburu','Marsabit','Turkana','Isiolo','Garissa','Wajir','Mandera',
  'Baringo','West Pokot','Elgeyo Marakwet','Laikipia','Nakuru','Trans-Nzoia','Uasin Gishu',
  'Nandi','Kericho','Bomet','Kisumu','Siaya','Homa Bay','Kisii','Nyamira','Migori',
  'Nairobi','Machakos','Kiambu','Murang’a','Kajiado','Makueni','Tharaka Nithi','Nyandarua',
  'Embu','Meru','Kirinyaga','Kitui','Taita Taveta','Nyeri','Tana River','Kwale','Kilifi','Lamu'
]

export default function AdminCreateOrder() {
  const [allProducts, setAllProducts] = useState([])
  const [products, setProducts] = useState([]) // display list after filtering
  const [selected, setSelected] = useState([]) // [{id, name, price, quantity, image, gender, ageRange, source}]
  const [isAuction, setIsAuction] = useState(false)
  const [county, setCounty] = useState('')
  const [customer, setCustomer] = useState({ name: '', phone: '', town: '', constituency: '', ward: '' })
  const [toast, setToast] = useState('')
  const [creating, setCreating] = useState(false)
  const [paymentLink, setPaymentLink] = useState('')

  // --- Load products; re-fetch when order type changes
  useEffect(() => {
    const fetchProducts = async (sourceHint) => {
      try {
        // Ask the API for just what we need (falls back to client filter if API ignores the param)
        const res = await fetch(`/api/products${sourceHint ? `?source=${sourceHint}` : ''}`)
        const data = await res.json()
        setAllProducts(Array.isArray(data) ? data : [])
      } catch (e) {
        console.error('Failed loading products', e)
        setAllProducts([])
      }
    }

    // Restore county for convenience
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(COUNTY_KEY) || ''
      if (saved) setCounty(saved)
    }

    fetchProducts(isAuction ? 'auction' : 'catalog')
    // Clear current selection when switching order type to avoid mixing sources
    setSelected([])
  }, [isAuction])

  // --- Filter the visible list based on toggle and availability
  useEffect(() => {
    const filtered = allProducts.filter(p => {
      const src = p.source || 'catalog'
      const okSource = isAuction ? src === 'auction' : src !== 'auction'
      const notSold  = !p.sold
      const inStock  = Number.isFinite(p.quantity) ? p.quantity > 0 : true
      return okSource && notSold && inStock
    })
    setProducts(filtered)
  }, [allProducts, isAuction])

  const addToSelection = (p) => {
    setSelected(prev => {
      if (prev.find(i => i.id === p._id)) return prev
      return [...prev, {
        id: p._id,
        name: p.name,
        price: p.price,
        image: p.images?.[0] || '',
        gender: p.gender || '',
        ageRange: p.ageRange || '',
        quantity: 1,
        source: p.source || 'catalog'
      }]
    })
  }

  const changeQty = (id, delta) => {
    setSelected(prev => prev.map(i =>
      i.id === id ? { ...i, quantity: Math.max(1, (i.quantity || 1) + delta) } : i
    ))
  }

  const removeItem = (id) => {
    setSelected(prev => prev.filter(i => i.id !== id))
  }

  const totalQty = useMemo(
    () => selected.reduce((s, i) => s + (i.quantity || 0), 0),
    [selected]
  )
  const itemsTotal = useMemo(
    () => selected.reduce((s, i) => s + (Number(i.price || 0) * Number(i.quantity || 0)), 0),
    [selected]
  )

  // --- Hops logic (auction only)
  const hops = useMemo(() => {
    if (!isAuction || !county) return NaN // show "select county" banner
    const info = getNearestHub(county)
    return Number(info.hops || 0)
  }, [isAuction, county])

  const lorries = useMemo(() => {
    if (!isAuction || !Number.isFinite(hops) || hops < 4) return 0
    return Math.ceil(totalQty / LORRY_CAP)
  }, [isAuction, hops, totalQty])

  const transportCost = useMemo(() => {
    if (!selected.length) return 0
    if (!isAuction) return PER_GOAT_AT_0 * totalQty
    if (!Number.isFinite(hops)) return 0
    if (hops === 0) return PER_GOAT_AT_0 * totalQty
    if (hops >= 1 && hops <= 3) return FLAT_1_TO_3
    return lorries * FLAT_4PLUS
  }, [selected, isAuction, hops, totalQty, lorries])

  const grandTotal = itemsTotal + transportCost
  const depositAmount = isAuction ? grandTotal : Math.round(grandTotal * 0.5)

  const showToast = (m) => {
    setToast(m)
    setTimeout(() => setToast(''), 3000)
  }

  // --- Create a shareable payment link
  const createPaymentLink = async () => {
    if (!selected.length) return showToast('Add at least one product.')
    if (!customer.name || !customer.phone) return showToast('Customer name & phone are required.')
    if (isAuction && !county) return showToast('County required for auction delivery.')

    setCreating(true)
    try {
      const res = await fetch('/api/admin/create-payment-link', {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({
          customer,
          county,
          items: selected,
          isAuction,
          itemsTotal,
          transportCost,
          grandTotal,
          depositAmount
        })
      })
      if (!res.ok) throw new Error('Failed to create link')
      const { url } = await res.json()
      setPaymentLink(url)
      showToast('Payment link created.')
      if (typeof window !== 'undefined' && county) localStorage.setItem(COUNTY_KEY, county)
    } catch (e) {
      showToast(e.message)
    } finally {
      setCreating(false)
    }
  }

  // --- Immediate STK push (create order -> pending, then push)
  const sendStkPush = async () => {
    if (!selected.length) return showToast('Add at least one product.')
    if (!customer.name || !customer.phone) return showToast('Customer name & phone are required.')
    if (isAuction && !county) return showToast('County required for auction delivery.')

    setCreating(true)
    try {
      // 1) STK
      const resp = await fetch('/api/pay/mpesa/initiate', {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({ phone: customer.phone, amount: depositAmount })
      })
      if (!resp.ok) throw new Error('STK init failed')
      const { CheckoutRequestID, ResponseCode } = await resp.json()
      if (ResponseCode !== '0') throw new Error('STK Push failed')

      // 2) Order (pending)
      const create = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({
          user:         null,
          customerName: customer.name,
          phone:        customer.phone,
          county,
          constituency: customer.constituency || '',
          ward:         customer.ward || '',
          town:         customer.town || '',
          cart:         selected,
          total:        grandTotal,
          paid:         0,
          balance:      grandTotal,
          tracking:     CheckoutRequestID,
          status:       'pending',
          placedAt:     new Date().toISOString(),
          source:       isAuction ? 'auction' : 'catalog',
          paymentMethod:'mpesa'
        })
      })
      if (!create.ok) throw new Error('Order create failed')
      showToast('STK push sent to customer phone.')
      if (typeof window !== 'undefined' && county) localStorage.setItem(COUNTY_KEY, county)
    } catch (e) {
      showToast(e.message)
    } finally {
      setCreating(false)
    }
  }

  // --- UI helpers
  const banner = (() => {
    if (!isAuction) return null
    return (
      <div className="alert alert-info">
        <strong>Auction delivery via {HUB_NAME}.</strong>{' '}
        {!Number.isFinite(hops) ? (
          <>Select the county to see transport & enable adding items.</>
        ) : hops === 0 ? (
          <>0 hops: Transport <strong>KSh {PER_GOAT_AT_0.toLocaleString()}</strong> per goat • Min <strong>1</strong>.</>
        ) : hops <= 3 ? (
          <>
            1–3 hops: Flat transport <strong>KSh {FLAT_1_TO_3.toLocaleString()}</strong>, minimum{' '}
            <strong>25</strong> goats.
          </>
        ) : (
          <>
            4+ hops: Transport <strong>KSh {FLAT_4PLUS.toLocaleString()}</strong> per 100 goats (ceil).
          </>
        )}
      </div>
    )
  })()

  return (
    <>
      <Head><title>Create Order • Admin • EfarmerKE</title></Head>

      <nav className="navbar navbar-expand-lg" style={{ backgroundColor: '#001f3f' }}>
        <div className="container-fluid">
          <Link href="/admin" className="navbar-brand text-white">← Back to Admin</Link>
        </div>
      </nav>

      <main className="container py-4">
        <h2 className="mb-3">Create Order</h2>

        <div className="row g-4">
          {/* Left: product picker */}
          <div className="col-lg-7">
            <div className="card">
              <div className="card-body">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h5 className="mb-0">Products</h5>
                  <div className="form-check">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id="isAuction"
                      checked={isAuction}
                      onChange={e => setIsAuction(e.target.checked)}
                    />
                    <label className="form-check-label" htmlFor="isAuction">Auction order</label>
                  </div>
                </div>

                <div className="alert alert-secondary py-2 mb-3">
                  Showing: <strong>{isAuction ? 'Auction Goats' : 'Marketplace Goats'}</strong>
                  {isAuction && <span> (county required for transport)</span>}
                </div>

                {/* County selector (auction only) */}
                {isAuction && (
                  <>
                    <label className="form-label">County (delivery)</label>
                    <select
                      className="form-select mb-2"
                      value={county}
                      onChange={e => setCounty(e.target.value)}
                    >
                      <option value="">-- Select County --</option>
                      {COUNTIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    {Number.isFinite(hops) && (
                      <div className="text-muted mb-3">
                        Hops for <strong>{county}</strong>: <strong>{hops}</strong>{' — '}
                        {hops === 0
                          ? `KSh ${PER_GOAT_AT_0.toLocaleString()} per goat • Min 1`
                          : hops <= 3
                            ? `Flat KSh ${FLAT_1_TO_3.toLocaleString()} • Min 25`
                            : `KSh ${FLAT_4PLUS.toLocaleString()} per 100 goats (ceil)`}
                      </div>
                    )}
                  </>
                )}

                <div style={{ maxHeight: 360, overflow: 'auto' }}>
                  <table className="table table-sm align-middle">
                    <thead>
                      <tr>
                        <th></th>
                        <th>Name</th>
                        <th>Price</th>
                        <th>Stock</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {products.map(p => (
                        <tr key={p._id}>
                          <td style={{ width: 64 }}>
                            {p.images?.[0] && (
                              <img
                                src={p.images[0]}
                                alt={p.name}
                                width={54}
                                height={54}
                                style={{ objectFit:'cover', borderRadius:4 }}
                              />
                            )}
                          </td>
                          <td>{p.name}</td>
                          <td>KSH {Number(p.price || 0).toLocaleString()}</td>
                          <td>{Number.isFinite(p.quantity) ? p.quantity : '—'}</td>
                          <td>
                            <button
                              className="btn btn-sm btn-outline-primary"
                              onClick={() => addToSelection(p)}
                              disabled={
                                !!selected.find(i => i.id === p._id) ||
                                (isAuction && !county) // 🔒 require county first
                              }
                              title={isAuction && !county ? 'Select county first' : 'Add'}
                            >
                              Add
                            </button>
                          </td>
                        </tr>
                      ))}
                      {!products.length && (
                        <tr><td colSpan={5}>No products.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Right: selected + customer */}
          <div className="col-lg-5">
            {banner}

            <div className="card mb-3">
              <div className="card-body">
                <h5 className="mb-3">Selected Items</h5>
                {selected.length === 0 ? (
                  <p className="text-muted">No items selected.</p>
                ) : (
                  <table className="table table-sm">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Qty</th>
                        <th>Subtotal</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.map(item => (
                        <tr key={item.id}>
                          <td>{item.name}</td>
                          <td>
                            <div className="d-flex align-items-center">
                              <button className="btn btn-light btn-sm" onClick={() => changeQty(item.id, -1)}>–</button>
                              <span className="mx-2">{item.quantity}</span>
                              <button className="btn btn-light btn-sm" onClick={() => changeQty(item.id, +1)}>+</button>
                            </div>
                          </td>
                          <td>KSH {(Number(item.price||0) * Number(item.quantity||0)).toLocaleString()}</td>
                          <td>
                            <button className="btn btn-sm btn-outline-danger" onClick={() => removeItem(item.id)}>✕</button>
                          </td>
                        </tr>
                      ))}
                      <tr>
                        <td colSpan={2} className="text-end fw-bold">Transport</td>
                        <td colSpan={2} className="fw-bold">KSH {transportCost.toLocaleString()}</td>
                      </tr>
                      <tr>
                        <td colSpan={2} className="text-end fs-5 fw-bold">Grand Total</td>
                        <td colSpan={2} className="fs-5 fw-bold">KSH {grandTotal.toLocaleString()}</td>
                      </tr>
                      <tr>
                        <td colSpan={2} className="text-end">Amount to collect now</td>
                        <td colSpan={2}>
                          <strong>KSH {depositAmount.toLocaleString()}</strong>{' '}
                          {isAuction ? '(full)' : '(50% deposit)'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className="card">
              <div className="card-body">
                <h5 className="mb-3">Customer & Delivery</h5>
                <div className="mb-2">
                  <label className="form-label">Full Name</label>
                  <input
                    className="form-control"
                    value={customer.name}
                    onChange={e => setCustomer(c => ({ ...c, name: e.target.value }))}
                  />
                </div>
                <div className="mb-2">
                  <label className="form-label">Phone (M-Pesa)</label>
                  <input
                    className="form-control"
                    placeholder="07xxxxxxxx or 2547xxxxxxxxx"
                    value={customer.phone}
                    onChange={e => setCustomer(c => ({ ...c, phone: e.target.value }))}
                  />
                </div>

                {/* County readout mirrors the picker (locked for auctions) */}
                <div className="mb-2">
                  <label className="form-label">County</label>
                  {isAuction ? (
                    <input className="form-control" value={county || ''} readOnly />
                  ) : (
                    <select
                      className="form-select"
                      value={county}
                      onChange={e => setCounty(e.target.value)}
                    >
                      <option value="">-- Select County --</option>
                      {COUNTIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  )}
                </div>

                <div className="mb-2">
                  <label className="form-label">Town (optional)</label>
                  <input
                    className="form-control"
                    value={customer.town}
                    onChange={e => setCustomer(c => ({ ...c, town: e.target.value }))}
                  />
                </div>

                <div className="d-flex gap-2 mt-3">
                  <button
                    className="btn btn-outline-primary"
                    disabled={!selected.length || creating}
                    onClick={createPaymentLink}
                  >
                    Generate Payment Link
                  </button>
                  <button
                    className="btn btn-success"
                    disabled={!selected.length || creating}
                    onClick={sendStkPush}
                  >
                    Send STK Prompt
                  </button>
                </div>

                {paymentLink && (
                  <div className="alert alert-success mt-3">
                    Payment link created:{' '}
                    <a href={paymentLink} target="_blank" rel="noreferrer">{paymentLink}</a>
                    <div className="mt-2">
                      <button
                        className="btn btn-sm btn-outline-secondary"
                        onClick={() => navigator.clipboard?.writeText(paymentLink)}
                      >
                        Copy link
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>
      </main>

      {toast && (
        <div className="position-fixed bottom-0 end-0 p-3" style={{ zIndex: 2000 }}>
          <div className="toast show">{toast}</div>
        </div>
      )}
    </>
  )
}
