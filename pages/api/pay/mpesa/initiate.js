// pages/api/pay/mpesa/initiate.js

import { Buffer } from 'buffer'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: 'Method Not Allowed' })
  }

  const { phone: rawPhone, amount } = req.body || {}
  if (!rawPhone || !amount) {
    return res.status(400).json({ error: 'Missing phone or amount' })
  }

  // ---- Normalize phone into 2547XXXXXXXX format ----
  let msisdn = rawPhone.replace(/\D/g, '')

  if (msisdn.startsWith('0')) {
    msisdn = '254' + msisdn.slice(1)
  } else if (/^7\d{8}$/.test(msisdn)) {
    msisdn = '254' + msisdn
  } else if (msisdn.startsWith('+')) {
    msisdn = msisdn.slice(1)
  }

  try {
    // 1️⃣ Get OAuth token
    const key    = process.env.MPESA_CONSUMER_KEY
    const secret = process.env.MPESA_CONSUMER_SECRET

    if (!key || !secret) {
      throw new Error('M-Pesa credentials not configured')
    }

    const authHeader = Buffer.from(`${key}:${secret}`).toString('base64')
    const tokenRes = await fetch(
      'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials',
      { headers: { Authorization: `Basic ${authHeader}` } }
    )
    if (!tokenRes.ok) {
      const text = await tokenRes.text().catch(() => '')
      throw new Error(`OAuth token error: ${tokenRes.status} ${text}`)
    }
    const { access_token } = await tokenRes.json()

    // 2️⃣ Build STK Push payload
    const shortcode = process.env.MPESA_SHORTCODE
    const passkey   = process.env.MPESA_PASSKEY
    const callback  = process.env.MPESA_CALLBACK_URL

    if (!shortcode || !passkey || !callback) {
      throw new Error('M-Pesa STK configuration missing')
    }

    const timestamp = new Date().toISOString()
      .replace(/\D/g, '')
      .slice(0, 14) // YYYYMMDDHHmmss

    const password = Buffer
      .from(`${shortcode}${passkey}${timestamp}`)
      .toString('base64')

    const stkPayload = {
      BusinessShortCode: shortcode,
      Password:          password,
      Timestamp:         timestamp,
      TransactionType:   'CustomerPayBillOnline',
      Amount:            amount,
      PartyA:            msisdn,
      PartyB:            shortcode,
      PhoneNumber:       msisdn,
      CallBackURL:       callback,
      AccountReference:  'EfarmerKE',
      TransactionDesc:   'Goat Purchase',
    }

    // 3️⃣ Send STK Push request
    const stkRes = await fetch(
      'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest',
      {
        method:  'POST',
        headers: {
          Authorization: `Bearer ${access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(stkPayload),
      }
    )

    if (!stkRes.ok) {
      const errText = await stkRes.text().catch(() => '')
      throw new Error(`STK Push failed: ${stkRes.status} ${errText}`)
    }

    const data = await stkRes.json()
    return res.status(200).json(data)

  } catch (err) {
    console.error('M-Pesa initiation error:', err)
    return res.status(500).json({ error: err.message })
  }
}
