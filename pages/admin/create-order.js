// pages/admin/create-order.js
import Head from 'next/head'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import getNearestHub from '../../lib/getNearestHub'

const PER_GOAT_AT_0 = 300
const FLAT_1_TO_3   = 7500
const FLAT_4PLUS    = 40000
const LORRY_CAP     = 100

// Keep aligned with the rest of the app
const COUNTY_KEY = 'efarmerke_auction_county'

// Optional: same county list you use on product/checkout (short list here is fine too)
const COUNTIES = [
  'Samburu','Marsabit','Turkana','Isiolo','Garissa','Wajir','Mandera',
  'Baringo','West Pokot','Elgeyo Marakwet','Laikipia','Nakuru','Trans-Nzoia','Uasin Gishu',
  'Nandi','Kericho','Bomet','Kisumu','Siaya','Homa Bay','Kisii','Nyamira','Migori',
  'Nairobi','Machakos','Kiambu','Murang’a','Kajiado','Makueni','Tharaka Nithi','Nyandarua',
  'Embu','Meru','Kirinyaga','Kitui','Taita Taveta','Nyeri','Tana River','Kwale','Kilifi','Lamu'
]

export default function AdminCreateOrder() {
  const [allProducts, setAllProducts] = useState([])
  const [selected, setSelected] = useState([]) // [{id, name, price, quantity, image, gender, ageRange, source}]
  const [isAuction, setIsAuction] = useState(false)

  // Delivery address
  const [county, setCounty] = useState('')
  const [constituency, setConstituency] = useState('')
  const [ward, setWard] = useState('')
  const [town, setTown] = useState('')

  const [customer, setCustomer] = useState({ name: '', phone: '' })
  const [toast, setToast] = useState('')
  const [creating, setCreating] = useState(false)
  const [paymentLink, setPaymentLink] = useState('')

  // Load products once
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/products')
        const data = await res.json()
        // Normalize source for safety
        const norm = (data || []).map(p => ({ ...p, source: p.source || 'catalog' }))
        setAllProducts(norm)
      } catch (e) {
        console.error('Failed loading products', e)
      }
    })()

    // Restore county (keeps transport math consistent with the rest of the app)
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(COUNTY_KEY) || ''
      if (saved) setCounty(saved)
    }
  }, [])

  // When toggling auction mode, clear selection if sources mismatch
  useEffect(() => {
    setSelected(prev => prev.filter(i => (isAuction ? i.source === 'auction' : i.source !== 'auction')))
  }, [isAuction])

  // Filter the list we show, so “auction order” only shows auction goats
  const productList = useMemo(
    () => allProducts.filter(p => (isAuction ? p.source === 'auction' : p.source !== 'auction')),
    [allProducts, isAuction]
  )

  const addToSelection = (p) => {
    setSelected(prev => {
      if (isAuction && p.source !== 'auction') return prev
      if (!isAuction && p.source === 'auction') return prev
      const exists = prev.find(i => i.id === p._id)
      if (exists) return prev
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

  // Hops/min logic identical to product/cart/checkout
  const info = useMemo(
    () => (isAuction && county ? getNearestHub(county) : { hops: 0, minGoats: 1, cost: 0 }),
    [isAuction, county]
  )
  const hops = Number(info.hops || 0)
  const minRequired = Number.isFinite(info.minGoats) ? info.minGoats : 1
  const lorries = isAuction && hops >= 4 ? Math.ceil(totalQty / LORRY_CAP) : 0

  const transportCost = useMemo(() => {
    if (!selected.length) return 0
    if (!isAuction) return PER_GOAT_AT_0 * totalQty
    if (!county) return 0
    if (hops === 0) return PER_GOAT_AT_0 * totalQty
    if (hops >= 1 && hops <= 3) return FLAT_1_TO_3
    return lorries * FLAT_4PLUS
  }, [selected, isAuction, county, hops, totalQty, lorries])

  const grandTotal = itemsTotal + transportCost
  const depositAmount = isAuction ? grandTotal : Math.round(grandTotal * 0.5)
  const belowMin = isAuction && county && totalQty < minRequired

  const showToast = (m) => {
    setToast(m)
    setTimeout(() => setToast(''), 3000)
  }

  // Create a shareable payment link
  const createPaymentLink = async () => {
    if (!selected.length) return showToast('Add at least one product.')
    if (!customer.name || !customer.phone) return showToast('Customer name & phone are required.')
    if (isAuction && !county) return showToast('County required for auction delivery.')
    if (belowMin) return showToast(`Minimum ${minRequired} goats required for ${county}.`)

    setCreating(true)
    try {
      const payload = {
        customer: {
          name: customer.name,
          phone: customer.phone
        },
        address: { county, constituency, ward, town },
        county,
        items: selected,
        isAuction,
        itemsTotal,
        transportCost,
        grandTotal,
        depositAmount,
        transportMeta: {
          hops,
          minRequired,
          lorries,
          perLorry: FLAT_4PLUS,
          perGoatAt0: PER_GOAT_AT_0,
          flat1to3: FLAT_1_TO_3
        }
      }

      const res = await fetch('/api/admin/create-payment-link', {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify(payload)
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

  // Immediate STK push (creates order->pending, pushes STK)
  const sendStkPush = async () => {
    if (!selected.length) return showToast('Add at least one product.')
    if (!customer.name || !customer.phone) return showToast('Customer name & phone are required.')
    if (isAuction && !county) return showToast('County required for auction delivery.')
    if (belowMin) return showToast(`Minimum ${minRequired} goats required for ${county}.`)

    setCreating(true)
    try {
      // 1) Initiate STK
      const resp = await fetch('/api/pay/mpesa/initiate', {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({ phone: customer.phone, amount: depositAmount })
      })
      if (!resp.ok) throw new Error('STK init failed')
      const { CheckoutRequestID, ResponseCode } = await resp.json()
      if (ResponseCode !== '0') throw new Error('STK Push failed')

      // 2) Create order in 'pending' with tracking and full delivery details
      const create = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({
          user:         null, // admin-created (attach known user id if you have it)
          customerName: customer.name,
          phone:        customer.phone,
          county,
          constituency,
          ward,
          town,
          cart:         selected,
          total:        grandTotal,
          paid:         0,
          balance:      grandTotal,
          tracking:     CheckoutRequestID,
          status:       'pending',
          placedAt:     new Date().toISOString(),
          source:       isAuction ? 'auction' : 'catalog',
          paymentMethod:'mpesa',
          transportMeta: {
            hops,
            minRequired,
            lorries,
            perLorry: FLAT_4PLUS,
            perGoatAt0: PER_GOAT_AT_0,
            flat1to3: FLAT_1_TO_3
          }
        })
      })
      if (!create.ok) throw new Error('Order create failed')
      showToast('STK push sent to customer phone.')
    } catch (e) {
      showToast(e.message)
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      <Head>
        <title>Create Order • Admin • EfarmerKE</title>
      </Head>

      <nav className="navbar navbar-expand-lg" style={{ backgroundColor: '#001f3f' }}>
        <div className="container-fluid">
          <Link href="/admin" className="navbar-brand text-white">
            ← Back to Admin
          </Link>
        </div>
      </nav>

      <main className="container py-4">
        <h2 className="mb-3">Create Order</h2>

        <div className="row g-4">
          {/* Left: product picker */}
          <div className="col-md-7">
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
                    <label className="form-check-label" htmlFor="isAuction">
                      Auction order
                    </label>
                  </div>
                </div>

                <div className="alert alert-secondary py-2">
                  Showing: <strong>{isAuction ? 'Auction Goats' : 'Marketplace Goats'}</strong>
                  {isAuction && (
                    <span className="ms-2">(county required for transport)</span>
                  )}
                </div>

                {isAuction && (
                  <div className="mb-3">
                    <label className="form-label">County (delivery)</label>
                    <select
                      className="form-select"
                      value={county}
                      onChange={e => setCounty(e.target.value)}
                    >
                      <option value="">-- Select County --</option>
                      {COUNTIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    {/* Hops rule preview — mirrors product page wording */}
                    <div className="small text-muted mt-2">
                      {county ? (
                        <>
                          Hops for <strong>{county}</strong>: <strong>{hops}</strong> —{' '}
                          {hops === 0
                            ? `KSh ${PER_GOAT_AT_0.toLocaleString()} per goat • Min 1`
                            : hops <= 3
                              ? `Flat KSh ${FLAT_1_TO_3.toLocaleString()} • Min ${minRequired}`
                              : `KSh ${FLAT_4PLUS.toLocaleString()} per 100 goats (ceil) • Min ${minRequired}`
                          }
                          {hops >= 4 && (
                            <> • Lorries needed: <strong>{lorries}</strong></>
                          )}
                        </>
                      ) : (
                        <em>Select your county of delivery to determine the cost of transportation.</em>
                      )}
                    </div>
                  </div>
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
                      {productList.map(p => (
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
                          <td>
                            {p.name}
                            {p.source === 'auction' && (
                              <span className="badge bg-secondary ms-2">auction</span>
                            )}
                          </td>
                          <td>KSH {Number(p.price || 0).toLocaleString()}</td>
                          <td>{Number.isFinite(p.quantity) ? p.quantity : '—'}</td>
                          <td>
                            <button
                              className="btn btn-sm btn-outline-primary"
                              onClick={() => addToSelection(p)}
                              disabled={!!selected.find(i => i.id === p._id)}
                            >
                              Add
                            </button>
                          </td>
                        </tr>
                      ))}
                      {!productList.length && (
                        <tr><td colSpan={5}>No products.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Right: cart and customer */}
          <div className="col-md-5">
            {/* Auction banner (same wording style) */}
            {isAuction && (
              <div className="alert alert-info">
                <strong>Auction delivery via Baringo Hub.</strong>{' '}
                {county ? (
                  hops === 0 ? (
                    <>0 hops: Transport <strong>KSh {PER_GOAT_AT_0.toLocaleString()}</strong> per goat, minimum <strong>1</strong>.</>
                  ) : hops <= 3 ? (
                    <>1–3 hops: Flat transport <strong>KSh {FLAT_1_TO_3.toLocaleString()}</strong>, minimum <strong>{minRequired}</strong> goats.</>
                  ) : (
                    <>4+ hops: Transport <strong>KSh {FLAT_4PLUS.toLocaleString()}</strong> per 100 goats (ceil), minimum <strong>{minRequired}</strong> goats. Lorries needed: <strong>{lorries}</strong>.</>
                  )
                ) : (
                  <em>Select your county of delivery to determine the cost of transportation.</em>
                )}
              </div>
            )}

            <div className="card mb-3">
              <div className="card-body">
                <h5 className="mb-3">Selected Items</h5>
                {selected.length === 0 ? (
                  <p className="text-muted">No items selected.</p>
                ) : (
                  <>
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

                    {belowMin && (
                      <div className="alert alert-warning">
                        Minimum quantity for delivery is <strong>{minRequired}</strong> goats for <strong>{county}</strong>.
                        Please increase quantity to proceed.
                      </div>
                    )}
                  </>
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

                {/* Delivery address fields (same semantics as checkout) */}
                <div className="row g-2">
                  <div className="col-md-6">
                    <label className="form-label">County</label>
                    <select
                      className="form-select"
                      value={county}
                      onChange={e => setCounty(e.target.value)}
                      disabled={!isAuction && !!county} // optional lock when not auction
                    >
                      <option value="">-- Select County --</option>
                      {COUNTIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">Constituency</label>
                    <input
                      className="form-control"
                      value={constituency}
                      onChange={e => setConstituency(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                </div>
                <div className="row g-2 mt-0">
                  <div className="col-md-6">
                    <label className="form-label">Ward</label>
                    <input
                      className="form-control"
                      value={ward}
                      onChange={e => setWard(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">Town / Centre</label>
                    <input
                      className="form-control"
                      value={town}
                      onChange={e => setTown(e.target.value)}
                      placeholder="e.g., Nyahururu"
                    />
                  </div>
                </div>

                <div className="d-flex gap-2 mt-3">
                  <button
                    className="btn btn-outline-primary"
                    disabled={!selected.length || creating || (isAuction && (!county || belowMin))}
                    onClick={createPaymentLink}
                  >
                    Generate Payment Link
                  </button>
                  <button
                    className="btn btn-success"
                    disabled={!selected.length || creating || (isAuction && (!county || belowMin))}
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
