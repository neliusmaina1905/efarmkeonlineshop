// pages/tracking.js
import { useRouter } from 'next/router'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import Head from 'next/head'

export default function Tracking() {
  const router = useRouter()
  const { code } = router.query
  const [order, setOrder] = useState(null)

  useEffect(() => {
    if (!code) return
    const orders = JSON.parse(localStorage.getItem('efarmerke_orders') || '[]')
    const found = orders.find(o => o.tracking === code)
    setOrder(found || false)
  }, [code])

  return (
    <>
      <Head>
        <title>Track Order | EfarmerKE</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <nav className="nav">
        <div className="brand">EfarmerKE</div>
        <div className="links">
          <Link href="/" className="link">Home</Link>
          <Link href="/products" className="link">Browse Goats</Link>
          <Link href="/cart" className="link">Cart</Link>
        </div>
      </nav>

      <div className="container">
        <h2>Track Your Order</h2>

        {!code && <p>Invalid link. No tracking code provided.</p>}

        {code && order === null && <p>Loading…</p>}

        {code && order === false && (
          <p>No order found with code <strong>{code}</strong>.</p>
        )}

        {order && (
          <>
            <p><strong>Tracking Code:</strong> {order.tracking}</p>
            <p><strong>Name:</strong> {order.customerName}</p>
            <p><strong>Phone:</strong> {order.phone}</p>
            <p><strong>Address:</strong> {order.address}</p>

            <h3>Items:</h3>
            <ul>
              {order.cart.map(item => (
                <li key={item.id}>
                  {item.quantity} × {item.name} @ KSH {item.price.toLocaleString()}
                </li>
              ))}
            </ul>

            <p className="total">
              <strong>Total:</strong> KSH {order.cart
                .reduce((s,i) => s + i.price * i.quantity, 0)
                .toLocaleString()}
            </p>

            <p><strong>Status:</strong> Pending payment confirmation…</p>
            {/* You can later replace this with real status from your database */}
          </>
        )}
      </div>

      <style jsx global>{`
        * { margin:0; padding:0; box-sizing:border-box; }
        html,body { font-family:'Poppins',sans-serif; background:#f5f5f5; }
        .nav {
          background:#001f3f; padding:1rem 2rem;
          display:flex; justify-content:space-between; align-items:center;
        }
        .brand { color:#fff; font-size:1.25rem; font-weight:600; }
        .links .link { color:#fff; margin-left:1rem; text-decoration:none; }
        .container {
          max-width:800px; margin:2rem auto; padding:1rem;
          background:#fff; border-radius:.5rem; box-shadow:0 4px 12px rgba(0,0,0,0.1);
        }
        h2 { margin-bottom:1rem; font-weight:600; }
        ul { list-style: disc; margin-left:1.5rem; margin-bottom:1rem; }
        .total { font-size:1.1rem; margin-top:1rem; }
      `}</style>
    </>
  )
}
