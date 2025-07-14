// pages/api/pay/mpesa/initiate.js

import crypto from 'crypto'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method Not Allowed' })
  }

  let { phone, amount } = req.body
  if (!phone || !amount) {
    return res.status(400).json({ error: 'Missing phone or amount' })
  }

  // ---- normalize phone into 2547XXXXXXXX format ----
  // strip non-digits:
  let msisdn = phone.replace(/\D/g, '')

  if (msisdn.startsWith('0')) {
    // leading zero → replace with country code
    msisdn = '254' + msisdn.slice(1)
  } else if (msisdn.startsWith('7')) {
    // e.g. someone pasted "712345678" → prefix
    msisdn = '254' + msisdn
  }
  // else if they included +254 already, msisdn is fine

  // now partyA & phoneNumber must use msisdn:
  phone = msisdn

  try {
    // 1. Get OAuth token
    const consumerKey    = process.env.MPESA_CONSUMER_KEY
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET
    const auth           = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64')

    const tokenRes = await fetch(
      'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials',
      { headers: { Authorization: `Basic ${auth}` } }
    )
    if (!tokenRes.ok) throw new Error('Failed to fetch OAuth token')
    const { access_token } = await tokenRes.json()

    // 2. Prepare STK Push request
    const shortcode = process.env.MPESA_SHORTCODE    // e.g. '174379'
    const passkey   = process.env.MPESA_PASSKEY      // Daraja passkey
    const timestamp = new Date().toISOString()
      .replace(/[^0-9]/g, '')
      .slice(0, 14)                                  // YYYYMMDDHHmmss

    const password = Buffer
      .from(shortcode + passkey + timestamp)
      .toString('base64')

    const stkBody = {
      BusinessShortCode: shortcode,
      Password:          password,
      Timestamp:         timestamp,
      TransactionType:   'CustomerPayBillOnline',
      Amount:            amount,
      PartyA:            phone,
      PartyB:            shortcode,
      PhoneNumber:       phone,
      CallBackURL:       process.env.MPESA_CALLBACK_URL,
      AccountReference:  'EfarmerKE',
      TransactionDesc:   'Goat Purchase',
    }

    // 3. Send STK Push request
    const stkRes = await fetch(
      'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest',
      {
        method:  'POST',
        headers: {
          Authorization: `Bearer ${access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(stkBody),
      }
    )

    if (!stkRes.ok) {
      const err = await stkRes.text()
      throw new Error(`STK Push failed: ${err}`)
    }

    const stkResponse = await stkRes.json()
    return res.status(200).json(stkResponse)

  } catch (error) {
    console.error('M-Pesa initiation error:', error)
    return res.status(500).json({ error: error.message })
  }
}
