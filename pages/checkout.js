// pages/checkout.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useContext } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../context/AuthContext'
import { loadStripe } from '@stripe/stripe-js'
import {
  Elements,
  CardElement,
  useStripe,
  useElements
} from '@stripe/react-stripe-js'

// -- load Stripe once at module scope
const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PK)

function CheckoutForm() {
  const { user } = useContext(AuthContext)
  const router   = useRouter()

  const [cart, setCart]               = useState([])
  const [orders, setOrders]           = useState([])
  const [formData, setFormData]       = useState({ customerName:'', phone:'', address:'' })
  const [method, setMethod]           = useState('mpesa') // or 'card'
  const [processing, setProcessing]   = useState(false)
  const [tracking, setTracking]       = useState(null)
  const [orderStatus, setOrderStatus] = useState(null)
  const [failReason, setFailReason]   = useState('')
  const [toast, setToast]             = useState('')
  const [completedOrder, setCompletedOrder] = useState(null)

  const stripe   = useStripe()
  const elements = useElements()

  const CART_KEY   = 'efarmerke_cart'
  const ORDERS_KEY = 'efarmerke_orders'

  useEffect(() => {
    setCart(JSON.parse(localStorage.getItem(CART_KEY) || '[]'))
    setOrders(JSON.parse(localStorage.getItem(ORDERS_KEY) || '[]'))
  }, [])

  const showToast = msg => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  const total          = cart.reduce((s,i)=>s+i.price*i.quantity,0)
  const depositAmount  = Math.round(total * 0.5)

  const handleChange = e =>
    setFormData(f => ({ ...f, [e.target.name]: e.target.value }))

  async function initiateMpesaPayment(phone, amount) {
    const res = await fetch('/api/pay/mpesa/initiate', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ phone, amount })
    })
    if (!res.ok) {
      const err = await res.json().catch(()=>({error:res.statusText}))
      throw new Error(err.error||res.statusText)
    }
    return res.json()
  }

  // for card: create PaymentIntent
  async function createCardPaymentIntent(amount) {
    const res = await fetch('/api/pay/card/create-payment-intent', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ amount: amount * 100 }) // cents
    })
    if (!res.ok) throw new Error('Could not create payment intent')
    return res.json()
  }

  async function handleMpesaSubmit(e) {
    e.preventDefault()
    setProcessing(true)
    showToast('Initiating 50% deposit M‑Pesa payment…')

    try {
      const resp = await initiateMpesaPayment(formData.phone, depositAmount)
      const { CheckoutRequestID, ResponseCode } = resp
      if (ResponseCode !== '0') throw new Error('STK push failed')

      showToast('Approve payment on your phone…')
      const order = {
        user:      user.id,
        ...formData,
        tracking:  CheckoutRequestID,
        cart,
        placedAt:  new Date().toISOString(),
        status:    'pending',
        total,
        paid:      depositAmount,
        balance:   total - depositAmount
      }
      // persist locally
      const updated = [...orders, order]
      localStorage.setItem(ORDERS_KEY, JSON.stringify(updated))
      localStorage.setItem(CART_KEY, JSON.stringify([]))
      setOrders(updated)
      setCart([])

      // server
      await fetch('/api/orders', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify(order)
      })

      setCompletedOrder(order)
      setTracking(CheckoutRequestID)
      setOrderStatus('pending')
    } catch (err) {
      console.error(err)
      showToast('Error: '+err.message)
    } finally {
      setProcessing(false)
    }
  }

  async function handleCardSubmit(e) {
    e.preventDefault()
    if (!stripe || !elements) return
    setProcessing(true)
    showToast('Creating card payment…')

    try {
      // 1) create PaymentIntent on server
      const { clientSecret } = await createCardPaymentIntent(total)
      showToast('Enter your card details…')

      // 2) confirm card payment
      const card = elements.getElement(CardElement)
      const { error, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
        payment_method: { card }
      })
      if (error) throw error
      if (paymentIntent.status !== 'succeeded') {
        throw new Error('Card payment failed')
      }

      showToast('Payment succeeded!')

      // build and persist your order as “paid”
      const order = {
        user:      user.id,
        ...formData,
        tracking:  paymentIntent.id,
        cart,
        placedAt:  new Date().toISOString(),
        status:    'paid',
        total,
        paid:      total,
        balance:   0
      }
      // local
      const updated = [...orders, order]
      localStorage.setItem(ORDERS_KEY, JSON.stringify(updated))
      localStorage.setItem(CART_KEY, JSON.stringify([]))
      setOrders(updated)
      setCart([])

      // server
      await fetch('/api/orders', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify(order)
      })

      setCompletedOrder(order)
      setOrderStatus('paid')
    } catch (err) {
      console.error(err)
      showToast('Error: '+err.message)
    } finally {
      setProcessing(false)
    }
  }

  // polling M‑Pesa status
  useEffect(() => {
    if (!tracking || method!=='mpesa') return
    const start = Date.now()
    const iv = setInterval(async ()=>{
      if (Date.now()-start > 30_000) {
        clearInterval(iv)
        setOrderStatus('failed')
        setFailReason('Payment timed out')
        return
      }
      try {
        const res = await fetch(`/api/orders/${tracking}`,{cache:'no-store'})
        if (!res.ok) throw new Error('lookup failed')
        const { status, failedReason } = await res.json()
        if (status==='paid'||status==='failed') {
          clearInterval(iv)
          setOrderStatus(status)
          if (status==='failed') setFailReason(failedReason)
        }
      }catch{}
    },2000)
    return ()=>clearInterval(iv)
  },[tracking,method])

  // — PENDING UI —
  if (tracking && orderStatus==='pending') {
    return (
      <div className="container py-4">
        <Head><title>Waiting for Payment… • EfarmerKE</title></Head>
        <h2>Waiting for payment…</h2>
        <p>Please approve the prompt on your phone.</p>
        <p>Your tracking code: <strong>{tracking}</strong></p>
      </div>
    )
  }

  // — SUCCESS UI —
  if (orderStatus==='paid' && completedOrder) {
    return (
      <div className="container py-4">
        <Head><title>Thank You • EfarmerKE</title></Head>
        <h2>Thank you, {completedOrder.customerName}!</h2>
        {method==='mpesa' && (
          <p>Your 50% deposit of KSH {completedOrder.paid.toLocaleString()} was successful.</p>
        )}
        {method==='card' && (
          <p>Your full payment of KSH {completedOrder.paid.toLocaleString()} was successful.</p>
        )}
        <p><strong>Tracking Code:</strong> {completedOrder.tracking}</p>
        {completedOrder.balance > 0 && (
          <p className="text-success">
            Remaining balance of KSH {completedOrder.balance.toLocaleString()} will be paid on delivery.
          </p>
        )}
        <button className="btn btn-success mt-3" onClick={()=>router.push('/products')}>
          Back to Goats
        </button>
      </div>
    )
  }

  // — FAILURE UI —
  if (orderStatus==='failed') {
    return (
      <div className="container py-4">
        <Head><title>Payment Failed • EfarmerKE</title></Head>
        <h2>Payment Failed</h2>
        <p>Reason: {failReason}</p>
        <button className="btn btn-primary" onClick={()=>setOrderStatus(null)}>
          Try Again
        </button>
      </div>
    )
  }

  // — DEFAULT FORM & SUMMARY —
  return (
    <>
      <Head>
        <title>Checkout • EfarmerKE</title>
        <meta name="viewport" content="width=device-width,initial-scale=1"/>
      </Head>
      <div className="container py-4">
        <Link href="/products"><a className="btn btn-success mb-4">← Browse Goats</a></Link>
        <h2 className="mb-4">Checkout</h2>

        {cart.length===0
          ? <p>Your cart is empty.</p>
          : <>
            <div className="mb-3">
              <label className="form-label">Payment Method</label>
              <div>
                <label className="me-3">
                  <input
                    type="radio"
                    value="mpesa"
                    checked={method==='mpesa'}
                    onChange={()=>setMethod('mpesa')}
                  /> M‑Pesa
                </label>
                <label>
                  <input
                    type="radio"
                    value="card"
                    checked={method==='card'}
                    onChange={()=>setMethod('card')}
                  /> Credit/Debit Card
                </label>
              </div>
            </div>

            <p className="alert alert-info">
              {method==='mpesa'
                ? <>You’re paying a <strong>50% deposit</strong> now. Remaining KSH { (total-depositAmount).toLocaleString() } due on delivery.</>
                : <>You’ll pay <strong>KSH { total.toLocaleString() }</strong> now by card.</>
              }
            </p>

            <table className="table mb-4">{/* … same as before … */}</table>

            <form onSubmit={method==='mpesa' ? handleMpesaSubmit : handleCardSubmit}>
              {/* customerName, phone, address fields */}
              {/* … same as before … */}

              {method==='card' && (
                <div className="mb-3">
                  <label className="form-label">Card Details</label>
                  <div className="border p-2">
                    <CardElement />
                  </div>
                </div>
              )}

              <button type="submit" className="btn btn-success" disabled={processing || (method==='card' && !stripe)}>
                {processing
                  ? 'Processing…'
                  : method==='mpesa'
                    ? `Pay 50% Deposit (KSH ${depositAmount.toLocaleString()})`
                    : `Pay by Card (KSH ${total.toLocaleString()})`}
              </button>
            </form>
          </>
        }
      </div>

      {toast && (
        <div className="position-fixed bottom-0 end-0 p-3" style={{ zIndex:2000 }}>
          <div className="toast show text-white bg-dark border-0">
            <div className="d-flex">
              <div className="toast-body">{toast}</div>
              <button className="btn-close btn-close-white me-2 m-auto" onClick={()=>setToast('')} />
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// wrap it all in Elements so `useStripe()` works
export default function CheckoutPage() {
  return (
    <Elements stripe={stripePromise}>
      <CheckoutForm />
    </Elements>
  )
}
