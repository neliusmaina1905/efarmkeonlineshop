// pages/admin/create-order.js
import Head from 'next/head'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import getNearestHub from '../../lib/getNearestHub'

const PER_GOAT   = 300
const FLAT_4PLUS = 40000
const LORRY_CAP  = 100
const HUB_NAME   = 'Baringo Hub'
const COUNTY_KEY = 'efarmerke_auction_county'

const COUNTIES = [
  'Samburu','Marsabit','Turkana','Isiolo','Garissa','Wajir','Mandera',
  'Baringo','West Pokot','Elgeyo Marakwet','Laikipia','Nakuru','Trans-Nzoia','Uasin Gishu',
  'Nandi','Kericho','Bomet','Kisumu','Siaya','Homa Bay','Kisii','Nyamira','Migori',
  'Nairobi','Machakos','Kiambu','Murang’a','Kajiado','Makueni','Tharaka Nithi','Nyandarua',
  'Embu','Meru','Kirinyaga','Kitui','Taita Taveta','Nyeri','Tana River','Kwale','Kilifi','Lamu'
]

export default function AdminCreateOrder() {
  const [allProducts, setAllProducts]   = useState([])
  const [loading, setLoading]           = useState(false)
  const [loadNote, setLoadNote]         = useState('')
  const [selected, setSelected]         = useState([])
  const [isAuction, setIsAuction]       = useState(false)
  const [county, setCounty]             = useState('')
  const [customer, setCustomer]         = useState({
    name: '',
    phone: '',
    town: '',
    constituency: '',
    ward: '',
  })
  const [toast, setToast]               = useState('')
  const [creating, setCreating]         = useState(false)

  // live payment (STK polling)
  const [trackingId, setTrackingId]     = useState('')
  const [orderStatus, setOrderStatus]   = useState('')
  const [orderPaid, setOrderPaid]       = useState(0)
  const [orderBalance, setOrderBalance] = useState(0)
  const pollTimerRef                    = useRef(null)

  // payment method + cash inputs
  const [paymentMethod, setPaymentMethod]   = useState('mpesa') // mpesa | cash
  const [cashNow, setCashNow]               = useState('')
  const [cashNote, setCashNote]             = useState('')
  const [createdOrderId, setCreatedOrderId] = useState('')

  // ------------------------------------------------
  // Data fetchers
  // ------------------------------------------------
  async function fetchAuctionItems() {
    try {
      const res = await fetch(`/api/auctions/items?active=1&ts=${Date.now()}`)
      if (!res.ok) return []
      const json = await res.json()
      if (Array.isArray(json)) return json
      if (Array.isArray(json.items)) return json.items
      if (Array.isArray(json.data))  return json.data
      return []
    } catch {
      return []
    }
  }

  async function fetchMarketProducts() {
    try {
      const res = await fetch(`/api/products?ts=${Date.now()}`)
      if (!res.ok) return []
      const json = await res.json()
      return Array.isArray(json) ? json : (json?.items || json?.data || [])
    } catch {
      return []
    }
  }

  useEffect(() => {
    (async () => {
      setLoading(true)
      setLoadNote('')
      try {
        const raw = isAuction
          ? await fetchAuctionItems()
          : await fetchMarketProducts()

        const normalized = (Array.isArray(raw) ? raw : []).map(p => {
          const id  = p._id || p.id
          const qty =
            Number.isFinite(p.quantity) ? p.quantity :
            Number.isFinite(p.available) ? p.available :
            Number.isFinite(p.stock)     ? p.stock     : 0

          return {
            _id: id,
            name: p.name || p.title || p.breed || 'Goats',
            price: Number(p.price || 0),
            quantity: Number(qty || 0),
            images: p.images || p.photos || [],
            gender: p.gender || '',
            ageRange: p.ageRange || p.age || '',
            reservedUntil: p.reservedUntil || null,
            sold: !!p.sold,
            source: isAuction ? 'auction' : (p.source || 'catalog'),
          }
        })

        const now = Date.now()
        const filtered = normalized.filter(p => {
          const notHeld =
            !p.reservedUntil || new Date(p.reservedUntil).getTime() <= now
          return p._id && p.price >= 0 && notHeld && p.sold !== true
        })

        setAllProducts(filtered)
        if (isAuction && filtered.length === 0) {
          setLoadNote(
            'No auction items found. Ensure /api/auctions/items returns active auction goats.'
          )
        }
      } finally {
        setLoading(false)
      }
    })()

    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(COUNTY_KEY) || ''
      if (saved) setCounty(saved)
    }
  }, [isAuction])

  const visibleProducts = useMemo(() => {
    const srcWanted = isAuction ? 'auction' : 'catalog'
    return allProducts.filter(p => p.source === srcWanted)
  }, [allProducts, isAuction])

  // ------------------------------------------------
  // Helpers
  // ------------------------------------------------
  const showToast = msg => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  const addToSelection = p => {
    if (!county) {
      showToast('Select the customer’s delivery county first.')
      return
    }
    setSelected(prev => {
      if (prev.find(i => i.id === p._id)) return prev
      return [
        ...prev,
        {
          id: p._id,
          name: p.name,
          price: p.price,
          image: p.images?.[0] || '',
          gender: p.gender || '',
          ageRange: p.ageRange || '',
          quantity: 1,
          source: isAuction ? 'auction' : 'catalog',
        },
      ]
    })
  }

  const changeQty = (id, delta) => {
    setSelected(prev =>
      prev.map(i =>
        i.id === id
          ? { ...i, quantity: Math.max(1, (i.quantity || 1) + delta) }
          : i
      )
    )
  }

  const removeItem = id =>
    setSelected(prev => prev.filter(i => i.id !== id))

  const totalQty = useMemo(
    () => selected.reduce((s, i) => s + (i.quantity || 0), 0),
    [selected]
  )

  const itemsTotal = useMemo(
    () =>
      selected.reduce(
        (s, i) =>
          s +
          Number(i.price || 0) * Number(i.quantity || 0),
        0
      ),
    [selected]
  )

  const hops = useMemo(() => {
    if (!county) return 0
    const info = getNearestHub(county)
    return Number(info.hops || 0)
  }, [county])

  const minRequired = useMemo(() => (hops === 0 ? 1 : 25), [hops])

  const lorries = useMemo(
    () => (hops >= 4 ? Math.ceil(totalQty / LORRY_CAP) : 0),
    [hops, totalQty]
  )

  const transportCost = useMemo(() => {
    if (!selected.length || !county) return 0
    if (hops <= 3) return PER_GOAT * totalQty
    return lorries * FLAT_4PLUS
  }, [selected, county, hops, totalQty, lorries])

  const grandTotal    = itemsTotal + transportCost
  const depositAmount = isAuction
    ? grandTotal
    : Math.round(grandTotal * 0.5)
  const minNotMet     =
    selected.length > 0 && totalQty < minRequired

  // ------------------------------------------------
  // STK push + start polling
  // ------------------------------------------------
  const sendStkPush = async () => {
    if (!selected.length)
      return showToast('Add at least one product.')
    if (!customer.name || !customer.phone)
      return showToast('Customer name and phone are required.')
    if (!county) return showToast('Select the delivery county.')
    if (!customer.constituency || !customer.ward)
      return showToast('Please fill Constituency and Ward.')
    if (minNotMet)
      return showToast(
        `Minimum ${minRequired} goats required for this route.`
      )

    setCreating(true)
    try {
      // 1) Initiate STK
      const resp = await fetch('/api/pay/mpesa/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: customer.phone,
          amount: depositAmount,
        }),
      })
      if (!resp.ok) throw new Error('STK init failed')
      const { CheckoutRequestID, ResponseCode } = await resp.json()
      if (ResponseCode !== '0')
        throw new Error('STK Push failed')

      // 2) Create the order
      const create = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: null,
          customerName: customer.name,
          phone: customer.phone,
          county,
          constituency: customer.constituency || '',
          ward: customer.ward || '',
          town: customer.town || '',
          cart: selected,
          total: grandTotal,
          paid: 0,
          balance: grandTotal,
          tracking: CheckoutRequestID,
          status: 'pending',
          placedAt: new Date().toISOString(),
          source: isAuction ? 'auction' : 'catalog',
          paymentMethod: 'mpesa',
          transportMeta: {
            hub: HUB_NAME,
            hops,
            lorries,
            perLorry: FLAT_4PLUS,
            minRequired,
          },
        }),
      })
      const createJson = await create.json().catch(() => ({}))
      if (!create.ok)
        throw new Error(
          createJson?.error || 'Order create failed'
        )

      // 3) Start polling
      setTrackingId(CheckoutRequestID)
      setOrderStatus('pending')
      setOrderPaid(0)
      setOrderBalance(grandTotal)

      showToast('STK push sent to customer phone.')
    } catch (e) {
      showToast(e.message)
    } finally {
      setCreating(false)
    }
  }

  // ------------------------------------------------
  // Cash order creation (unique tracking) + decrement stock
  // ------------------------------------------------
  const createCashOrder = async () => {
    if (!selected.length)
      return showToast('Add at least one product.')
    if (!customer.name || !customer.phone)
      return showToast('Customer name and phone are required.')
    if (!county) return showToast('Select the delivery county.')
    if (!customer.constituency || !customer.ward)
      return showToast('Please fill Constituency and Ward.')

    if (totalQty < minRequired) {
      showToast(
        `Below route minimum (${minRequired}). Order will be pooled for transport.`
      )
    }

    // Parse safely and compare in cents
    const clean = String(cashNow ?? '').replace(/[^\d.]/g, '')
    const paid  = Number(clean)
    const due   = Number(isAuction ? grandTotal : depositAmount)

    if (!Number.isFinite(paid) || paid <= 0) {
      return showToast(
        'Invalid cash amount. Enter numbers only, e.g. 13600.'
      )
    }

    const toCents   = n => Math.round(Number(n) * 100)
    const paidCents = toCents(paid)
    const dueCents  = toCents(due)

    // allow equal
    if (paidCents < dueCents) {
      return showToast(
        `Cash must be at least KSh ${Math.round(
          due
        ).toLocaleString()} for this order.`
      )
    }

    const totalRounded = Math.round(Number(grandTotal) || 0)
    const status =
      paidCents >= toCents(totalRounded) ? 'paid' : 'partial'
    const paidNowInt = Math.round(paidCents / 100)

    // Unique tracking for admin cash orders to avoid E11000
    const cashTracking =
      'cash_admin_' +
      Date.now() +
      '_' +
      Math.random().toString(36).slice(2, 8)

    setCreating(true)
    try {
      // 1) create the order
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: null,
          customerName: customer.name,
          phone: customer.phone,
          county,
          constituency: customer.constituency || '',
          ward: customer.ward || '',
          town: customer.town || '',
          cart: selected,
          total: totalRounded,
          paid: paidNowInt,
          balance: Math.max(0, totalRounded - paidNowInt),
          tracking: cashTracking,
          status,
          placedAt: new Date().toISOString(),
          source: isAuction ? 'auction' : 'catalog',
          paymentMethod: 'cash',
          cashMeta: {
            note: cashNote || '',
            collectedAt: new Date().toISOString(),
          },
          transportMeta: {
            hub: HUB_NAME,
            hops,
            lorries,
            perLorry: FLAT_4PLUS,
            minRequired,
          },
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok)
        throw new Error(json?.error || 'Order create failed')

      // 2) decrement product stock (this also updates Auction totals via API)
      await Promise.all(
        selected.map(item =>
          fetch(`/api/products/${item.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ decrementBy: item.quantity }),
          })
        )
      )

      // 3) update local Stock column so UI reflects new quantities
      setAllProducts(prev =>
        prev.map(p => {
          const match = selected.find(i =>
            String(i.id) === String(p._id)
          )
          if (!match) return p
          const newQty = Math.max(
            0,
            Number(p.quantity || 0) - Number(match.quantity || 0)
          )
          return { ...p, quantity: newQty }
        })
      )

      // 4) update order state banner
      setCreatedOrderId(json?.id || json?._id || '')
      setOrderStatus(status)
      setOrderPaid(paidNowInt)
      setOrderBalance(
        Math.max(0, totalRounded - paidNowInt)
      )
      setTrackingId('') // no polling for cash
      showToast(
        status === 'paid'
          ? 'Cash received. Order paid.'
          : 'Cash deposit recorded.'
      )
    } catch (e) {
      console.error('Cash order error:', e)
      showToast(e.message)
    } finally {
      setCreating(false)
    }
  }

  // ------------------------------------------------
  // Polling effect for STK
  // ------------------------------------------------
  useEffect(() => {
    const stopStatuses = new Set([
      'paid',
      'partial',
      'failed',
      'cancelled',
    ])

    async function tick() {
      if (!trackingId) return
      try {
        const res = await fetch(
          `/api/orders/track?tracking=${encodeURIComponent(
            trackingId
          )}&ts=${Date.now()}`
        )
        if (!res.ok) return
        const data = await res.json()
        if (data?.status) setOrderStatus(data.status)
        if (Number.isFinite(data?.paid))
          setOrderPaid(Number(data.paid))
        if (Number.isFinite(data?.balance))
          setOrderBalance(Number(data.balance))

        if (data?.status && stopStatuses.has(data.status)) {
          clearInterval(pollTimerRef.current)
          pollTimerRef.current = null

          if (data.status === 'paid')
            showToast('Payment received. Order fully paid.')
          else if (data.status === 'partial')
            showToast('Deposit received. Balance remaining.')
          else if (
            data.status === 'failed' ||
            data.status === 'cancelled'
          )
            showToast('Payment failed or was cancelled.')
        }
      } catch {
        // ignore polling errors
      }
    }

    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }

    if (trackingId) {
      tick()
      pollTimerRef.current = setInterval(tick, 3000)
    }

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
    }
  }, [trackingId])

  // Pause polling when tab hidden; resume when visible
  useEffect(() => {
    function onVis() {
      if (!trackingId) return
      if (document.visibilityState === 'hidden') {
        if (pollTimerRef.current) {
          clearInterval(pollTimerRef.current)
          pollTimerRef.current = null
        }
      } else {
        if (!pollTimerRef.current) {
          pollTimerRef.current = setInterval(async () => {
            try {
              const res = await fetch(
                `/api/orders/track?tracking=${encodeURIComponent(
                  trackingId
                )}&ts=${Date.now()}`
              )
              if (!res.ok) return
              const data = await res.json()
              if (data?.status) setOrderStatus(data.status)
              if (Number.isFinite(data?.paid))
                setOrderPaid(Number(data.paid))
              if (Number.isFinite(data?.balance))
                setOrderBalance(Number(data.balance))
            } catch {
              // ignore
            }
          }, 3000)
        }
      }
    }

    document.addEventListener('visibilitychange', onVis)
    return () =>
      document.removeEventListener('visibilitychange', onVis)
  }, [trackingId])

  // ------------------------------------------------
  // UI
  // ------------------------------------------------
  return (
    <>
      <Head>
        <title>Create Order • Admin • EfarmerKE</title>
      </Head>

      <nav
        className="navbar navbar-expand-lg"
        style={{ backgroundColor: '#001f3f' }}
      >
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
                        setSelected([])
                      }}
                    />
                    <label
                      className="form-check-label"
                      htmlFor="isAuction"
                    >
                      Auction order
                    </label>
                  </div>
                </div>

                <div className="alert alert-secondary py-2">
                  Showing:{' '}
                  <strong>
                    {isAuction
                      ? 'Auction Goats'
                      : 'Marketplace Goats'}
                  </strong>{' '}
                  {isAuction && (
                    <span>(county required for transport)</span>
                  )}
                </div>

                <div className="mb-3">
                  <label className="form-label">
                    County (delivery)
                  </label>
                  <select
                    className="form-select"
                    value={county}
                    onChange={e => setCounty(e.target.value)}
                  >
                    <option value="">
                      -- Select County --
                    </option>
                    {COUNTIES.map(c => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {county && (
                  <div className="alert alert-info">
                    <strong>Delivery via {HUB_NAME}.</strong>{' '}
                    {hops === 0 && (
                      <>
                        0 hops: Transport{' '}
                        <strong>
                          KSh {PER_GOAT.toLocaleString()}
                        </strong>{' '}
                        per goat, minimum{' '}
                        <strong>1</strong>.
                      </>
                    )}
                    {hops >= 1 && hops <= 3 && (
                      <>
                        {hops} hop{hops > 1 ? 's' : ''}: Transport{' '}
                        <strong>
                          KSh {PER_GOAT.toLocaleString()}
                        </strong>{' '}
                        per goat, minimum{' '}
                        <strong>25</strong>.
                      </>
                    )}
                    {hops >= 4 && (
                      <>
                        {hops} hops: Transport{' '}
                        <strong>
                          KSh {FLAT_4PLUS.toLocaleString()}
                        </strong>{' '}
                        per 100 goats (<em>ceil</em>), minimum{' '}
                        <strong>25</strong>. Lorries needed:{' '}
                        <strong>{lorries}</strong>.
                      </>
                    )}
                  </div>
                )}

                <div
                  style={{
                    maxHeight: 360,
                    overflow: 'auto',
                  }}
                >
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
                        <tr>
                          <td colSpan={5}>Loading…</td>
                        </tr>
                      )}
                      {!loading &&
                        visibleProducts.map(p => (
                          <tr key={p._id}>
                            <td style={{ width: 64 }}>
                              {p.images?.[0] && (
                                <img
                                  src={p.images[0]}
                                  alt={p.name}
                                  width={54}
                                  height={54}
                                  style={{
                                    objectFit: 'cover',
                                    borderRadius: 4,
                                  }}
                                />
                              )}
                            </td>
                            <td>{p.name}</td>
                            <td>
                              KSH{' '}
                              {Number(
                                p.price || 0
                              ).toLocaleString()}
                            </td>
                            <td>
                              {Number.isFinite(p.quantity)
                                ? p.quantity
                                : '—'}
                            </td>
                            <td>
                              <button
                                className="btn btn-sm btn-outline-primary"
                                onClick={() =>
                                  addToSelection(p)
                                }
                                disabled={!county}
                                title={
                                  county
                                    ? 'Add'
                                    : 'Select county first'
                                }
                              >
                                Add
                              </button>
                            </td>
                          </tr>
                        ))}
                      {!loading &&
                        visibleProducts.length === 0 && (
                          <tr>
                            <td colSpan={5}>
                              No products.
                              {loadNote && (
                                <div className="small text-muted mt-1">
                                  {loadNote}
                                </div>
                              )}
                            </td>
                          </tr>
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
                  <p className="text-muted">
                    No items selected.
                  </p>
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
                                <button
                                  className="btn btn-light btn-sm"
                                  onClick={() =>
                                    changeQty(item.id, -1)
                                  }
                                >
                                  –
                                </button>
                                <span className="mx-2">
                                  {item.quantity}
                                </span>
                                <button
                                  className="btn btn-light btn-sm"
                                  onClick={() =>
                                    changeQty(item.id, +1)
                                  }
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td>
                              KSH{' '}
                              {(
                                Number(item.price || 0) *
                                Number(item.quantity || 0)
                              ).toLocaleString()}
                            </td>
                            <td>
                              <button
                                className="btn btn-sm btn-outline-danger"
                                onClick={() =>
                                  removeItem(item.id)
                                }
                              >
                                ✕
                              </button>
                            </td>
                          </tr>
                        ))}
                        <tr>
                          <td
                            colSpan={2}
                            className="text-end fw-bold"
                          >
                            Transport
                          </td>
                          <td
                            colSpan={2}
                            className="fw-bold"
                          >
                            KSH{' '}
                            {transportCost.toLocaleString()}
                          </td>
                        </tr>
                        <tr>
                          <td
                            colSpan={2}
                            className="text-end fs-5 fw-bold"
                          >
                            Grand Total
                          </td>
                          <td
                            colSpan={2}
                            className="fs-5 fw-bold"
                          >
                            KSH{' '}
                            {grandTotal.toLocaleString()}
                          </td>
                        </tr>
                        <tr>
                          <td
                            colSpan={2}
                            className="text-end"
                          >
                            Amount to collect now
                          </td>
                          <td colSpan={2}>
                            <strong>
                              KSH{' '}
                              {depositAmount.toLocaleString()}
                            </strong>{' '}
                            {isAuction
                              ? '(full)'
                              : '(50% deposit)'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </>
                )}
              </div>
            </div>

            <div className="card">
              <div className="card-body">
                <h5 className="mb-3">
                  Customer & Delivery
                </h5>

                {/* STK live banner */}
                {trackingId && (
                  <div
                    className={`alert ${
                      orderStatus === 'paid'
                        ? 'alert-success'
                        : orderStatus === 'partial'
                        ? 'alert-info'
                        : orderStatus === 'failed' ||
                          orderStatus === 'cancelled'
                        ? 'alert-danger'
                        : 'alert-warning'
                    } mb-3`}
                  >
                    <div className="d-flex justify-content-between">
                      <span>
                        Status:{' '}
                        <strong className="text-uppercase">
                          {orderStatus || 'pending'}
                        </strong>
                        {orderStatus &&
                          (orderStatus === 'paid' ||
                            orderStatus === 'partial') && (
                            <>
                              {' '}
                              • Paid:{' '}
                              <strong>
                                KSh{' '}
                                {orderPaid.toLocaleString()}
                              </strong>{' '}
                              • Balance:{' '}
                              <strong>
                                KSh{' '}
                                {orderBalance.toLocaleString()}
                              </strong>
                            </>
                          )}
                      </span>
                      <code className="small">
                        #{trackingId.slice(-8)}
                      </code>
                    </div>
                  </div>
                )}

                {/* Cash success banner */}
                {createdOrderId &&
                  paymentMethod === 'cash' && (
                    <div className="alert alert-success mb-3">
                      Order created by cash. Status:{' '}
                      <strong className="text-uppercase">
                        {orderStatus}
                      </strong>{' '}
                      • Paid:{' '}
                      <strong>
                        KSh {orderPaid.toLocaleString()}
                      </strong>{' '}
                      • Balance:{' '}
                      <strong>
                        KSh{' '}
                        {orderBalance.toLocaleString()}
                      </strong>
                      <div className="small mt-1">
                        <code>Order ID: {createdOrderId}</code>
                      </div>
                    </div>
                  )}

                <div className="mb-2">
                  <label className="form-label">
                    Full Name
                  </label>
                  <input
                    className="form-control"
                    value={customer.name}
                    onChange={e =>
                      setCustomer(c => ({
                        ...c,
                        name: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="mb-2">
                  <label className="form-label">
                    Phone (M-Pesa)
                  </label>
                  <input
                    className="form-control"
                    placeholder="07xxxxxxxx or 2547xxxxxxxxx"
                    value={customer.phone}
                    onChange={e =>
                      setCustomer(c => ({
                        ...c,
                        phone: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="mb-2">
                  <label className="form-label">
                    Town (optional)
                  </label>
                  <input
                    className="form-control"
                    value={customer.town}
                    onChange={e =>
                      setCustomer(c => ({
                        ...c,
                        town: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="mb-2">
                  <label className="form-label">
                    Constituency
                  </label>
                  <input
                    className="form-control"
                    value={customer.constituency}
                    onChange={e =>
                      setCustomer(c => ({
                        ...c,
                        constituency: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="mb-2">
                  <label className="form-label">
                    Ward
                  </label>
                  <input
                    className="form-control"
                    value={customer.ward}
                    onChange={e =>
                      setCustomer(c => ({
                        ...c,
                        ward: e.target.value,
                      }))
                    }
                  />
                </div>

                {/* Payment method */}
                <hr className="my-3" />
                <h6 className="mb-2">Payment Method</h6>
                <div className="d-flex gap-3 mb-2">
                  <div className="form-check">
                    <input
                      className="form-check-input"
                      type="radio"
                      name="paymethod"
                      id="pm-mpesa"
                      value="mpesa"
                      checked={paymentMethod === 'mpesa'}
                      onChange={() =>
                        setPaymentMethod('mpesa')
                      }
                    />
                    <label
                      className="form-check-label"
                      htmlFor="pm-mpesa"
                    >
                      M-Pesa STK
                    </label>
                  </div>
                  <div className="form-check">
                    <input
                      className="form-check-input"
                      type="radio"
                      name="paymethod"
                      id="pm-cash"
                      value="cash"
                      checked={paymentMethod === 'cash'}
                      onChange={() =>
                        setPaymentMethod('cash')
                      }
                    />
                    <label
                      className="form-check-label"
                      htmlFor="pm-cash"
                    >
                      Cash
                    </label>
                  </div>
                </div>

                {paymentMethod === 'cash' && (
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label">
                        Cash received now
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        className="form-control"
                        value={cashNow}
                        onChange={e =>
                          setCashNow(e.target.value)
                        }
                        placeholder={String(depositAmount)}
                      />
                      <div className="form-text">
                        Minimum to accept is{' '}
                        {isAuction
                          ? 'full amount.'
                          : 'the deposit.'}
                      </div>
                    </div>
                    <div className="col-6">
                      <label className="form-label">
                        Receipt or note (optional)
                      </label>
                      <input
                        className="form-control"
                        value={cashNote}
                        onChange={e =>
                          setCashNote(e.target.value)
                        }
                        placeholder="Receipt number or note"
                      />
                    </div>
                  </div>
                )}

                {/* Action buttons */}
                <div className="d-flex flex-wrap gap-2 mt-3">
                  {paymentMethod === 'mpesa' && (
                    <button
                      className="btn btn-success"
                      onClick={sendStkPush}
                      disabled={creating}
                    >
                      {creating
                        ? 'Sending STK…'
                        : 'Send STK Prompt'}
                    </button>
                  )}
                  {paymentMethod === 'cash' && (
                    <button
                      className="btn btn-warning"
                      onClick={createCashOrder}
                      disabled={creating}
                      title="Will validate required fields on click"
                    >
                      {creating
                        ? 'Recording…'
                        : 'Record Cash Payment'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {toast && (
        <div
          className="position-fixed bottom-0 end-0 p-3"
          style={{ zIndex: 2000 }}
        >
          <div className="toast show">{toast}</div>
        </div>
      )}
    </>
  )
}
