// pages/checkout.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/router'

export default function Checkout() {
  const [cart, setCart] = useState([])
  const [orders, setOrders] = useState([])
  const [formData, setFormData] = useState({ customerName: '', phone: '', address: '' })
  const [processing, setProcessing] = useState(false)
  const [confirmation, setConfirmation] = useState(null)
  const [toast, setToast] = useState('')

  const CART_KEY = 'efarmerke_cart'
  const ORDERS_KEY = 'efarmerke_orders'
  const router = useRouter()

  const getStored = key =>
    typeof window === 'undefined'
      ? []
      : JSON.parse(localStorage.getItem(key) || '[]')

  const setStored = (key, data) => {
    localStorage.setItem(key, JSON.stringify(data))
  }

  useEffect(() => {
    setCart(getStored(CART_KEY))
    setOrders(getStored(ORDERS_KEY))
  }, [])

  const showToastMsg = msg => {
    setToast(msg)
    setTimeout(() => setToast(''), 2000)
  }

  const total = cart.reduce((sum, i) => sum + i.price * i.quantity, 0)

  const handleChange = e => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const initiateMpesaPayment = async (phone, amount) => {
    const res = await fetch('/api/pay/mpesa/initiate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, amount }),
    })
    return res.json()
  }

  const handleSubmit = async e => {
    e.preventDefault()
    setProcessing(true)
    showToastMsg('Initiating M-Pesa payment…')

    try {
      // 1️⃣ Record checkout-start
      await fetch('/api/analytics/checkout', { method: 'POST' }).catch(console.error)

      const resp = await initiateMpesaPayment(formData.phone, total)
      if (resp.ResponseCode === '0') {
        showToastMsg('Approve payment on your phone…')

        // generate tracking code
        const tracking = 'EK' + Date.now()
        const order = { ...formData, tracking, cart, placedAt: new Date().toISOString() }

        // persist locally
        const updated = [...orders, order]
        setStored(ORDERS_KEY, updated)
        setStored(CART_KEY, [])
        setOrders(updated)
        setCart([])
        setConfirmation({ name: formData.customerName, tracking })

        // 2️⃣ Record purchase on successful payment initiation
        await fetch('/api/analytics/purchase', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: tracking, amount: total })
        }).catch(console.error)
      } else {
        showToastMsg('Payment initiation failed')
      }
    } catch (err) {
      console.error(err)
      showToastMsg('Error initiating payment')
    } finally {
      setProcessing(false)
    }
  }

  // --- Thank You Screen ---
  if (confirmation) {
    return (
      <>
        <Head>
          <title>Thank You • EfarmerKE</title>
        </Head>

        <div className="container py-4">
          <h2>Thank you, {confirmation.name}!</h2>
          <p>Your order has been placed.</p>
          <p><strong>Tracking Code:</strong> {confirmation.tracking}</p>
          <button
            className="btn btn-success mt-3"
            onClick={() => router.push('/products')}
          >
            Back to Goats
          </button>
        </div>
      </>
    )
  }

  // --- Checkout Form & Summary ---
  return (
    <>
      <Head>
        <title>Checkout • EfarmerKE</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="container py-4">
        {/* Back to Products */}
        <Link href="/products" legacyBehavior>
          <a className="btn btn-success mb-4">
            &larr; Browse Goats
          </a>
        </Link>

        <h2 className="mb-4">Checkout</h2>

        {cart.length === 0 ? (
          <p>Your cart is empty.</p>
        ) : (
          <>
            {/* Order Summary */}
            <table className="table mb-4">
              <thead className="table-light">
                <tr>
                  <th></th>
                  <th>Item</th>
                  <th>Unit Price</th>
                  <th>Qty</th>
                  <th>Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {cart.map(item => (
                  <tr key={item.id}>
                    <td>
                      <img
                        src={item.image}
                        alt={item.name}
                        style={{ width: '50px', height: '50px', objectFit: 'cover' }}
                        className="rounded"
                      />
                    </td>
                    <td>{item.name}</td>
                    <td>KSH {item.price.toLocaleString()}</td>
                    <td>{item.quantity}</td>
                    <td>KSH {(item.price * item.quantity).toLocaleString()}</td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={4} className="text-end fw-bold">Total:</td>
                  <td className="fw-bold">KSH {total.toLocaleString()}</td>
                </tr>
              </tbody>
            </table>

            {/* Checkout Form */}
            <form onSubmit={handleSubmit} className="mb-4">
              <div className="mb-3">
                <label htmlFor="customerName" className="form-label">Full Name</label>
                <input
                  id="customerName"
                  name="customerName"
                  type="text"
                  className="form-control"
                  required
                  onChange={handleChange}
                  disabled={processing}
                />
              </div>
              <div className="mb-3">
                <label htmlFor="phone" className="form-label">Phone Number</label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  className="form-control"
                  required
                  maxLength="13"
                  pattern="^(07\d{8}|01\d{8}|2547\d{9}|2541\d{9})$"
                  placeholder="07xxxxxxxx or 2547xxxxxxxxx"
                  onChange={handleChange}
                  disabled={processing}
                />
              </div>
              <div className="mb-3">
                <label htmlFor="address" className="form-label">Delivery Address</label>
                <textarea
                  id="address"
                  name="address"
                  rows="2"
                  className="form-control"
                  required
                  onChange={handleChange}
                  disabled={processing}
                />
              </div>
              <button
                type="submit"
                className="btn btn-success"
                disabled={processing}
              >
                {processing
                  ? 'Processing…'
                  : `Pay KSH ${total.toLocaleString()} & Place Order`}
              </button>
            </form>
          </>
        )}
      </div>

      {/* Toast */}
      <div
        id="toast"
        className="position-fixed bottom-0 end-0 p-3"
        style={{ zIndex: 2000 }}
      >
        {toast && (
          <div className="toast show align-items-center text-white bg-dark border-0">
            <div className="d-flex">
              <div className="toast-body">{toast}</div>
              <button
                type="button"
                className="btn-close btn-close-white me-2 m-auto"
                onClick={() => setToast('')}
              ></button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
