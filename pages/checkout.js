// pages/checkout.js
import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect, useContext } from 'react'
import { useRouter } from 'next/router'
import { AuthContext } from '../context/AuthContext'

export default function Checkout() {
  const { user } = useContext(AuthContext)
  const [cart, setCart]           = useState([])
  const [orders, setOrders]       = useState([])
  const [formData, setFormData]   = useState({ customerName:'', phone:'', address:'' })
  const [processing, setProcessing] = useState(false)
  const [tracking, setTracking]     = useState(null)
  const [orderStatus, setStatus]    = useState(null)    // 'pending' | 'paid' | 'failed'
  const [failReason, setFailReason] = useState('')
  const [toast, setToast]           = useState('')

  const CART_KEY   = 'efarmerke_cart'
  const ORDERS_KEY = 'efarmerke_orders'
  const router     = useRouter()

  // load local state
  useEffect(() => {
    setCart(JSON.parse(localStorage.getItem(CART_KEY)||'[]'))
    setOrders(JSON.parse(localStorage.getItem(ORDERS_KEY)||'[]'))
  }, [])

  const total   = cart.reduce((sum,i)=>sum + i.price*i.quantity,0)
  const deposit = Math.ceil(total * 0.5)
  const balance = total - deposit

  const showToast = msg => {
    setToast(msg)
    setTimeout(()=>setToast(''),3000)
  }
  const handleChange = e =>
    setFormData(f=>({ ...f, [e.target.name]: e.target.value }))

  async function initiateMpesaPayment(phone, amount){
    const res = await fetch('/api/pay/mpesa/initiate', {
      method:'POST',
      headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ phone, amount })
    })
    if(!res.ok){
      const err = await res.json().catch(()=>({ error:res.statusText }))
      throw new Error(err.error||res.statusText)
    }
    return res.json()
  }

  const handleSubmit = async e => {
    e.preventDefault()
    if(!user){
      showToast('Please sign in to place an order.')
      return
    }
    setProcessing(true)
    showToast(`Initiating M‑Pesa deposit of KSH ${deposit}…`)

    try {
      const resp = await initiateMpesaPayment(formData.phone, deposit)
      const { CheckoutRequestID, ResponseCode } = resp

      if (ResponseCode==='0') {
        showToast('Approve payment on your phone…')

        const order = {
          user:        user.id,
          ...formData,
          tracking:    CheckoutRequestID,
          cart,
          totalAmount: total,
          depositPaid: deposit,
          balanceDue:  balance,
          placedAt:    new Date().toISOString(),
          status:      'deposit_pending'
        }

        // local
        const updated = [...orders, order]
        localStorage.setItem(ORDERS_KEY, JSON.stringify(updated))
        localStorage.setItem(CART_KEY, JSON.stringify([]))
        setOrders(updated)
        setCart([])

        // server
        await fetch('/api/orders', {
          method:'POST',
          headers:{ 'Content-Type':'application/json' },
          body:JSON.stringify(order)
        })

        // start polling
        setTracking(CheckoutRequestID)
        setStatus('pending')
      } else {
        showToast('Payment initiation failed')
      }
    } catch(err){
      console.error(err)
      showToast('Error: '+err.message)
    } finally {
      setProcessing(false)
    }
  }

  // poll for status
  useEffect(()=>{
    if(!tracking) return
    const start = Date.now()
    const iv = setInterval(async ()=>{
      if(Date.now()-start>30000){
        clearInterval(iv)
        setStatus('failed')
        setFailReason('Payment timed out.')
        return
      }
      try {
        const res = await fetch(`/api/orders/${tracking}`,{ cache:'no-store' })
        if(res.status>=400) throw new Error('Lookup failed')
        const { status, failedReason } = await res.json()
        if(status==='paid'||status==='failed'){
          setStatus(status)
          if(status==='failed') setFailReason(failedReason)
          clearInterval(iv)
        }
      } catch(e){ console.error(e) }
    },2000)
    return ()=>clearInterval(iv)
  },[tracking])

  if(tracking && orderStatus==='pending'){
    return (
      <div className="container py-4">
        <Head><title>Waiting for Deposit… • EfarmerKE</title></Head>
        <h2>Waiting for deposit…</h2>
        <p>Please approve the STK prompt on your phone.</p>
        <p>Your tracking code: <strong>{tracking}</strong></p>
        <p><em>Checking status…</em></p>
      </div>
    )
  }

  if(orderStatus==='paid'){
    return (
      <div className="container py-4">
        <Head><title>Deposit Received • EfarmerKE</title></Head>
        <h2>Thank you, {formData.customerName}!</h2>
        <p>Your 50% deposit of KSH {deposit.toLocaleString()} has been received.</p>
        <p><strong>Balance due on delivery:</strong> KSH {balance.toLocaleString()}</p>
        <button className="btn btn-success mt-3"
                onClick={()=>router.push('/products')}>
          Back to Goats
        </button>
      </div>
    )
  }

  if(orderStatus==='failed'){
    return (
      <div className="container py-4">
        <Head><title>Deposit Failed • EfarmerKE</title></Head>
        <h2>Deposit Failed</h2>
        <p>Reason: {failReason}</p>
        <button className="btn btn-primary" onClick={()=>setStatus(null)}>
          Try Again
        </button>
      </div>
    )
  }

  // default form
  return (
    <>
      <Head>
        <title>Checkout • EfarmerKE</title>
        <meta name="viewport" content="width=device-width,initial-scale=1"/>
      </Head>
      <div className="container py-4">
        <Link href="/products" legacyBehavior>
          <a className="btn btn-success mb-4">← Browse Goats</a>
        </Link>
        <h2 className="mb-4">Checkout</h2>

        {cart.length===0
          ? <p>Your cart is empty.</p>
          : (
            <>
              <table className="table mb-4">
                <thead className="table-light">
                  <tr>
                    <th/> <th>Item</th><th>Unit Price</th>
                    <th>Qty</th><th>Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {cart.map(i=>(
                    <tr key={i.id}>
                      <td>
                        <img src={i.image}
                             alt={i.name}
                             style={{width:50,height:50,objectFit:'cover'}}
                             className="rounded"/>
                      </td>
                      <td>{i.name}</td>
                      <td>KSH {i.price.toLocaleString()}</td>
                      <td>{i.quantity}</td>
                      <td>KSH {(i.price*i.quantity).toLocaleString()}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={4} className="text-end fw-bold">Total:</td>
                    <td className="fw-bold">KSH {total.toLocaleString()}</td>
                  </tr>
                  <tr>
                    <td colSpan={4} className="text-end fw-bold">Deposit (50%):</td>
                    <td className="fw-bold">KSH {deposit.toLocaleString()}</td>
                  </tr>
                </tbody>
              </table>
              <p className="text-muted mb-4">
                <em>Balance of KSH {balance.toLocaleString()} will be collected on delivery.</em>
              </p>

              <form onSubmit={handleSubmit} className="mb-4">
                <div className="mb-3">
                  <label htmlFor="customerName" className="form-label">
                    Full Name
                  </label>
                  <input id="customerName" name="customerName" type="text"
                         className="form-control" required
                         value={formData.customerName}
                         onChange={handleChange}
                         disabled={processing}/>
                </div>
                <div className="mb-3">
                  <label htmlFor="phone" className="form-label">
                    Phone Number
                  </label>
                  <input id="phone" name="phone" type="tel"
                         className="form-control"
                         required placeholder="07xxxxxxxx or 2547xxxxxxxxx"
                         value={formData.phone}
                         onChange={handleChange}
                         disabled={processing}/>
                </div>
                <div className="mb-3">
                  <label htmlFor="address" className="form-label">
                    Delivery Address
                  </label>
                  <textarea id="address" name="address"
                            rows="2" className="form-control"
                            required
                            value={formData.address}
                            onChange={handleChange}
                            disabled={processing}/>
                </div>
                <button type="submit"
                        className="btn btn-success"
                        disabled={processing}>
                  {processing
                    ? 'Processing…'
                    : `Pay Deposit (KSH ${deposit.toLocaleString()}) & Place Order`}
                </button>
              </form>
            </>
          )}
      </div>

      {toast && (
        <div className="position-fixed bottom-0 end-0 p-3" style={{zIndex:2000}}>
          <div className="toast show text-white bg-dark border-0">
            <div className="d-flex">
              <div className="toast-body">{toast}</div>
              <button type="button"
                      className="btn-close btn-close-white me-2 m-auto"
                      onClick={()=>setToast('')}/>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
