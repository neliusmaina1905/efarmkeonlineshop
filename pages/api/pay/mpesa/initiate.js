// pages/api/pay/mpesa/initiate.js
import { Buffer } from 'buffer'
import dbConnect from '../../../../lib/mongodb'
import Order from '../../../../models/Order'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' })
  }

  const { phone, amount, orderId } = req.body || {}

  if (!phone || !amount || !orderId) {
    return res.status(400).json({ error: 'Missing phone, amount, or orderId' })
  }

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    return res.status(400).json({ error: 'Invalid orderId' })
  }

  // Normalize MSISDN
  let msisdn = String(phone).replace(/\D/g, '')
  if (msisdn.startsWith('0')) msisdn = '254' + msisdn.slice(1)
  if (!msisdn.startsWith('254')) msisdn = '254' + msisdn

  try {
    const key = process.env.MPESA_CONSUMER_KEY
    const secret = process.env.MPESA_CONSUMER_SECRET
    const shortcode = process.env.MPESA_SHORTCODE
    const passkey = process.env.MPESA_PASSKEY
    const callbackUrl = process.env.MPESA_CALLBACK_URL

    if (!key || !secret || !shortcode || !passkey || !callbackUrl) {
      throw new Error('M-Pesa environment variables missing')
    }

    // OAuth
    const authHeader = Buffer.from(`${key}:${secret}`).toString('base64')
    const tokenRes = await fetch(
      'https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials',
      { headers: { Authorization: `Basic ${authHeader}` } }
    )

    const { access_token } = await tokenRes.json()

    const timestamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64')

    const stkPayload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: Number(amount),
      PartyA: msisdn,
      PartyB: shortcode,
      PhoneNumber: msisdn,
      CallBackURL: callbackUrl,
      AccountReference: 'EfarmerKE',
      TransactionDesc: 'Goat Purchase',
    }

    const stkRes = await fetch(
      'https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(stkPayload),
      }
    )

    const data = await stkRes.json()

    if (!data?.CheckoutRequestID) {
      return res.status(500).json({ error: 'STK Push failed', data })
    }

    // 🔐 ONLY UPDATE EXISTING ORDER
    await dbConnect()

    await Order.findByIdAndUpdate(
      orderId,
      {
        $set: {
          tracking: data.CheckoutRequestID,
          phone: msisdn,
          status: 'pending',
          paymentMethod: 'mpesa',
        },
      },
      { new: true }
    )

    return res.status(200).json(data)
  } catch (err) {
    console.error('M-Pesa initiate error:', err)
    return res.status(500).json({ error: err.message })
  }
}
