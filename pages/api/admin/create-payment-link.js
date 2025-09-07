// pages/api/admin/create-payment-link.js
import dbConnect from '../../../lib/mongodb'
import Order from '../../../models/Order'
import crypto from 'crypto'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  // TODO: verify admin auth (e.g., from session/JWT)
  try {
    await dbConnect()
    const {
      customer, county, items, isAuction,
      itemsTotal, transportCost, grandTotal, depositAmount
    } = req.body

    if (!customer?.name || !customer?.phone) return res.status(400).json({ error: 'Missing customer' })
    if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'No items' })

    const token = crypto.randomBytes(16).toString('hex')
    const expiresAt = new Date(Date.now() + 1000*60*60*48) // 48h

    const doc = await Order.create({
      user: null, // admin-created; optionally link a known user
      customerName: customer.name,
      phone: customer.phone,
      county: county || null,
      town: customer.town || null,
      cart: items,
      total: grandTotal,
      paid: 0,
      balance: grandTotal, // not paid yet
      status: 'awaiting_payment',
      placedAt: new Date().toISOString(),
      source: isAuction ? 'auction' : 'catalog',
      paymentMethod: null,
      paymentLinkToken: token,
      paymentLinkExpires: expiresAt,
      // convenience: store computed pieces
      meta: { itemsTotal, transportCost, depositAmount }
    })

    const protocol = req.headers['x-forwarded-proto'] || 'http'
    const host = req.headers['host']
    const url = `${protocol}://${host}/pay/${token}`

    return res.status(200).json({ url, orderId: doc._id })
  } catch (e) {
    console.error('create-payment-link error', e)
    return res.status(500).json({ error: 'Server error' })
  }
}
