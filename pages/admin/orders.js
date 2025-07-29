// pages/admin/orders.js
import React from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useEffect, useState } from 'react'

// define order status sequence
const STEPS = [
  'pending',
  'paid',
  'packed',
  'out_for_delivery',
  'delivered'
]

export default function AdminOrders() {
  const [orders, setOrders]     = useState([])
  const [loading, setLoading]   = useState(true)
  const [updating, setUpdating] = useState(false)
  const [expanded, setExpanded] = useState(null)

  useEffect(() => {
    fetch('/api/orders')
      .then(r => r.json())
      .then(data => {
        setOrders(data)
        setLoading(false)
      })
      .catch(err => {
        console.error(err)
        setLoading(false)
      })
  }, [])

  const updateStatus = async (tracking, nextStatus) => {
    setUpdating(true)
    try {
      const res = await fetch(`/api/orders/${tracking}`, {
        method:  'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ status: nextStatus })
      })
      if (!res.ok) throw new Error('Failed to update status')
      const updated = await fetch('/api/orders').then(r => r.json())
      setOrders(updated)
    } catch (e) {
      console.error(e)
    } finally {
      setUpdating(false)
    }
  }

  const toggleDetails = tracking =>
    setExpanded(prev => (prev === tracking ? null : tracking))

  return (
    <>
      <Head>
        <title>Admin • Orders</title>
        <link
          href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css"
          rel="stylesheet"
        />
      </Head>
      {/* …the rest stays exactly the same… */}
    </>
  )
}
