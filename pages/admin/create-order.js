// pages/admin/create-order.js
import Head from 'next/head'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import getNearestHub from '../../lib/getNearestHub'

const PER_GOAT = 300
const FLAT_4PLUS = 40000
const LORRY_CAP = 100
const HUB_NAME = 'Baringo Hub'

const COUNTY_KEY = 'efarmerke_auction_county'

// Same list you use elsewhere
const COUNTIES = [
  'Samburu','Marsabit','Turkana','Isiolo','Garissa','Wajir','Mandera',
  'Baringo','West Pokot','Elgeyo Marakwet','Laikipia','Nakuru','Trans-Nzoia','Uasin Gishu',
  'Nandi','Kericho','Bomet','Kisumu','Siaya','Homa Bay','Kisii','Nyamira','Migori',
  'Nairobi','Machakos','Kiambu','Murang’a','Kajiado','Makueni','Tharaka Nithi','Nyandarua',
  'Embu','Meru','Kirinyaga','Kitui','Taita Taveta','Nyeri','Tana River','Kwale','Kilifi','Lamu'
]

export default function AdminCreateOrder() {
  const [allProducts, setAllProducts] = useState([])
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState([]) // [{id, name, price, quantity, image, gender, ageRange, source}]
  const [isAuction, setIsAuction] = useState(false)
  const [county, setCounty] = useState('')
  const [customer, setCustomer] = useState({ name: '', phone: '', town: '', constituency: '', ward: '' })
  const [toast, setToast] = useState('')
  const [creating, setCreating] = useState(false)
  const [paymentLink, setPaymentLink] = useState('')

  // Load (and reload) products when toggling auction/marketplace
  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        // Use the dedicated auctions endpoint when in auction mode
        const url = isAuction ? '/api/auctions/items' : '/api/products'
        const res = await fetch(`${url}?ts=${Date.now()}`) // cache-bust
        const data = await res.json()

        // Normalize a bit and keep source explicit
        const normalized = (Array.isArray(data) ? data : []).map(p => ({
          _id: p._id || p.id,
          name: p.name,
          price: p.price || 0,
          quantity: Number.isFinite(p.quantity) ? p.quantity : (Number(p.stock) || 0),
          images: p.images || [],
          gender: p.gender || '',
          ageRange: p.ageRange || '',
          reservedUntil: p.reservedUntil || null,
          sold: !!p.sold,
          source: (p.source || (isAuction ? 'auction' : 'catalog'))
        }))
        setAllProducts(normalized)
      } catch (e) {
        console.error('Failed loading products', e)
        setAllProducts([])
      } finally {
        setLoading(false)
      }
    }
    load()

    // restore county (helps keep consistency)
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(COUNTY_KEY) || ''
      if (saved) setCounty(saved)
    }
  }, [isAuction])

  // Only show products matching the current mode and that are not sold/reserved
  const visibleProducts = useMemo(() => {
    const now = Date.now()
    return allProducts.filter(p => {
      const srcOk = isAuction ? p.source === 'auction' : p.source !== 'auction'
      const notSold = p.sold !== true
      const notHeld = !p.reservedUntil || new Date(p.reservedUntil).getTime() <= now
      return srcOk && notSold && notHeld
    })
  }, [allProducts, isAuction])

  // Selection helpers
  const addToSelection = (p) => {
    // Require county BEFORE adding (both market & auction), so transport math is correct
    if (!county) {
      showToast('Select the customer’s delivery county first.')
      return
    }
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
        source: isAuction ? 'auction' : 'catalog'
      }]
    })
  }

  const changeQty = (id, delta) => {
    setSelected(prev => prev.map(i =>
      i.id === id ? { ...i, quantity: Math.max(1, (i.quantity || 1) + delta) } : i
    ))
  }

  const removeItem = (id) => setSelected(prev => prev.filter(i => i.id !== id))

  const totalQty = useMemo(
    () => selected.reduce((s, i) => s + (i.quantity || 0), 0),
    [selected]
  )
  const itemsTotal = useMemo(
    () => selected.reduce((s, i) => s + (Number(i.price || 0) * Number(i.quantity || 0)), 0),
    [selected]
  )

  // Hops + minimums (derived from getNearestHub)
  const hops = useMemo(() => {
    if (!county) return 0
    const info = getNearestHub(county)
    return Number(info.hops || 0)
  }, [county])

  const minRequired = useMemo(() => (hops === 0 ? 1 : 25), [hops])

  // Transport rules you specified:
  // 0 hops: 300/goat (min 1)
  // 1–3 hops: 300/goat (min 25)
  // 4+ hops: 40,000 per 100 goats (ceil) (min 25)
  const lorries = useMemo(
    () => (hops >= 4 ? Math.ceil(totalQty / LORRY_CAP) : 0),
    [hops, totalQty]
  )

  const transportCost = useMemo(() => {
    if (!selected.length || !county) return 0
    if (hops <= 3) return PER_GOAT * totalQty
    return lorries * FLAT_4PLUS
  }, [selected, county, hops, totalQty, lorries])

  const grandTotal = itemsTotal + transportCost
  const depositAmount = isAuction ? grandTotal : Math.round(grandTotal * 0.5)

  const minNotMet = selected.length > 0 && totalQty < minRequired

  const showToast = (m) => {
    setToast(m)
    setTimeout(() => setToast(''), 3000)
  }

  // Create a shareable payment link
  const createPaymentLink = async () => {
    if (!selected.length) return showToast('Add at least one product.')
    if (!customer.name || !customer.phone) return showToast('Customer name & phone are required.')
    if (!county) return showToast('Select the delivery county.')
    if (minNotMet) return showToast(`Minimum ${minRequired} goats required for this route.`)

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
          depositAmount,
          hops,
          minRequired,
          lorries,
          hub: HUB_NAME
        })
      })
      if (!res.ok) throw new Error('Failed to create link')
      const { url } = await res.json()
      setPaymentLink(url)
      showToast('Payment link created.')
      if (typeof window !== 'undefined') localStorage.setItem(COUNTY_KEY, county)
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
    if (!county) return showToast('Select the delivery county.')
    if (minNotMet) return showToast(`Minimum ${minRequired} goats required for this route.`)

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

      // 2) Create order in 'pending' with tracking
      const create = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({
          user:         null, // admin created – attach user id if known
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
          paymentMethod:'mpesa',
          transportMeta: {
            hub: HUB_NAME,
            hops,
            lorries,
            perLorry: FLAT_4PLUS,
            minRequired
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
                      onChange={e => {
                        setIsAuction(e.target.checked)
                        setSelected([]) // reset selection on switch
                      }}
                    />
                    <label className="form-check-label" htmlFor="isAuction">
                      Auction order
                    </label>
                  </div>
                </div>

                <div className="alert alert-secondary py-2">
                  Showing: <strong>{isAuction ? 'Auction Goats' : 'Marketplace Goats'}</strong>{' '}
                  {isAuction && <span>(county required for transport)</span>}
                </div>

                {/* County is required before adding for BOTH modes */}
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
                </div>

                {/* Auction route info banner (only if county picked) */}
                {county && (
                  <div className="alert alert-info">
                    <strong>Delivery via {HUB_NAME}.</strong>{' '}
                    {hops === 0 && (
                      <>0 hops: Transport <strong>KSh {PER_GOAT.toLocaleString()}</strong> per goat, minimum <strong>1</strong>.</>
                    )}
                    {hops >= 1 && hops <= 3 && (
                      <>
                        {hops} hop{hops > 1 ? 's' : ''}: Transport <strong>KSh {PER_GOAT.toLocaleString()}</strong> per goat, minimum <strong>25</strong>.
                      </>
                    )}
                    {hops >= 4 && (
                      <>
                        {hops} hops: Transport <strong>KSh {FLAT_4PLUS.toLocaleString()}</strong> per 100 goats (<em>ceil</em>), minimum <strong>25</strong>.{' '}
                        Lorries needed: <strong>{lorries}</strong>.
                      </>
                    )}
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
                      {loading && (
                        <tr><td colSpan={5}>Loading…</td></tr>
                      )}
                      {!loading && visibleProducts.map(p => (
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
                              disabled={!county}
                              title={county ? 'Add' : 'Select county first'}
                            >
                              Add
                            </button>
                          </td>
                        </tr>
                      ))}
                      {!loading && visibleProducts.length === 0 && (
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
                    {minNotMet && (
                      <div className="alert alert-warning mt-2">
                        Minimum quantity for this route is <strong>{minRequired}</strong> goats.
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
                    disabled={!selected.length || creating || !county || minNotMet}
                    onClick={createPaymentLink}
                  >
                    Generate Payment Link
                  </button>
                  <button
                    className="btn btn-success"
                    disabled={!selected.length || creating || !county || minNotMet}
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
