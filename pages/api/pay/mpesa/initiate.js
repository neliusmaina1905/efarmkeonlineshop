// pages/api/pay/mpesa/initiate.js
import { Buffer } from 'buffer'
import dbConnect from '../../../../lib/mongodb'
import Order from '../../../../models/Order'
import mongoose from 'mongoose'

const OAUTH_URL =
  'https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials'
const STK_URL =
  'https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest'

function pickOrderIdentifier(body) {
  // support many shapes the frontend might send
  return (
    body?.orderId ||
    body?.id ||
    body?.order?._id ||
    body?.order?._id?.toString?.() ||
    body?.order || // sometimes order is a string id
    body?.tracking || // fallback ONLY if you really send a tracking/id string
    null
  )
}

function normalizeMsisdn(phone) {
  let msisdn = String(phone || '').replace(/\D/g, '')
  if (msisdn.startsWith('0')) msisdn = '254' + msisdn.slice(1)
  if (!msisdn.startsWith('254')) msisdn = '254' + msisdn
  return msisdn
}

export default async function handler(req, res) {
  // prevent any edge/proxy caching weirdness
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: 'Method Not Allowed' })
  }

  try {
    const body = req.body || {}

    const phone = body.phone || body.phoneNumber || body.msisdn
    const amountRaw = body.amount ?? body.total ?? body.payable
    const orderIdentifier = pickOrderIdentifier(body)

    const amount = Number(amountRaw)

    if (!phone || !Number.isFinite(amount) || amount <= 0 || !orderIdentifier) {
      return res.status(400).json({
        error: 'Missing phone, amount, or orderId',
        received: {
          phone: Boolean(phone),
          amount: amountRaw,
          orderId: orderIdentifier,
        },
      })
    }

    const msisdn = normalizeMsisdn(phone)

    const key = process.env.MPESA_CONSUMER_KEY
    const secret = process.env.MPESA_CONSUMER_SECRET
    const shortcode = process.env.MPESA_SHORTCODE
    const passkey = process.env.MPESA_PASSKEY
    const callbackUrl = process.env.MPESA_CALLBACK_URL

    if (!key || !secret || !shortcode || !passkey || !callbackUrl) {
      return res
        .status(500)
        .json({ error: 'M-Pesa environment variables missing' })
    }

    // 1) OAuth
    const authHeader = Buffer.from(`${key}:${secret}`).toString('base64')
    const tokenRes = await fetch(OAUTH_URL, {
      headers: { Authorization: `Basic ${authHeader}` },
    })

    const tokenJson = await tokenRes.json().catch(() => ({}))
    if (!tokenRes.ok || !tokenJson?.access_token) {
      return res.status(500).json({
        error: 'Failed to get M-Pesa access token',
        data: tokenJson,
      })
    }

    const access_token = tokenJson.access_token

    // 2) STK push
    const timestamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString(
      'base64',
    )

    const stkPayload = {
      BusinessShortCode: String(shortcode),
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: Math.round(amount),
      PartyA: msisdn,
      PartyB: String(shortcode),
      PhoneNumber: msisdn,
      CallBackURL: callbackUrl,
      AccountReference: 'EfarmerKE',
      TransactionDesc: 'Goat Purchase',
    }

    const stkRes = await fetch(STK_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(stkPayload),
    })

    const stkJson = await stkRes.json().catch(() => ({}))

    // Safaricom returns ResponseCode etc even when it fails
    if (!stkRes.ok || !stkJson?.CheckoutRequestID) {
      return res.status(500).json({
        error: 'STK Push failed',
        data: stkJson,
      })
    }

    // 3) Update order: by _id if valid, else by tracking
    await dbConnect()

    const checkoutId = stkJson.CheckoutRequestID

    const isObjectId = mongoose.Types.ObjectId.isValid(orderIdentifier)
    const query = isObjectId
      ? { _id: orderIdentifier }
      : { tracking: String(orderIdentifier) }

    const updated = await Order.findOneAndUpdate(
      query,
      {
        $set: {
          tracking: checkoutId, // key for callback + polling
          phone: msisdn,
          status: 'pending',
          paymentMethod: 'mpesa',
        },
      },
      { new: true },
    ).lean()

    if (!updated) {
      // STK succeeded but order not found — still return checkoutId so UI can track it
      return res.status(200).json({
        ...stkJson,
        warning: 'STK started but order not found to update',
      })
    }

    return res.status(200).json(stkJson)
  } catch (err) {
    console.error('M-Pesa initiate error:', err)
    return res.status(500).json({ error: err.message || 'Server error' })
  }
}
