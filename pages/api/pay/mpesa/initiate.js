// pages/api/pay/mpesa/initiate.js
import { Buffer } from 'buffer'
import dbConnect from '../../../../lib/mongodb'
import Order from '../../../../models/Order'
import mongoose from 'mongoose'

function normalizeMsisdn(phone) {
  let msisdn = String(phone || '').trim()
  if (msisdn.startsWith('+')) msisdn = msisdn.slice(1)
  msisdn = msisdn.replace(/\D/g, '')

  if (msisdn.startsWith('0')) {
    msisdn = '254' + msisdn.slice(1)
  } else if (/^[17]\d{8}$/.test(msisdn)) {
    msisdn = '254' + msisdn
  }
  return msisdn
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: 'Method Not Allowed' })
  }

  console.log('⚙️ M-Pesa env present:', {
    hasKey: Boolean(process.env.MPESA_CONSUMER_KEY),
    hasSecret: Boolean(process.env.MPESA_CONSUMER_SECRET),
    hasShortcode: Boolean(process.env.MPESA_SHORTCODE),
    hasPasskey: Boolean(process.env.MPESA_PASSKEY),
    hasCallback: Boolean(process.env.MPESA_CALLBACK_URL),
  })

  const {
    phone,
    amount,

    // optional link to existing order
    orderId,

    // optional order details (if you want initiate.js to create/upsert the order)
    customerName,
    county,
    constituency,
    ward,
    town,
    address,
    cart,
    total,
    source,
    paymentMethod,
    transportMeta,
  } = req.body || {}

  if (!phone || amount === undefined || amount === null) {
    return res.status(400).json({ error: 'Missing phone or amount' })
  }

  const msisdn = normalizeMsisdn(phone)
  const amt = Number(amount)
  if (!msisdn || !Number.isFinite(amt) || amt <= 0) {
    return res.status(400).json({ error: 'Invalid phone or amount' })
  }

  try {
    // 1) OAuth token
    const key = process.env.MPESA_CONSUMER_KEY
    const secret = process.env.MPESA_CONSUMER_SECRET
    if (!key || !secret) throw new Error('M-Pesa credentials not configured')

    const authHeader = Buffer.from(`${key}:${secret}`).toString('base64')
    const tokenRes = await fetch(
      'https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials',
      { headers: { Authorization: `Basic ${authHeader}` } }
    )

    if (!tokenRes.ok) {
      const text = await tokenRes.text().catch(() => '')
      throw new Error(`OAuth error: ${tokenRes.status} ${text}`)
    }

    const { access_token } = await tokenRes.json()

    // 2) STK payload
    const shortcode = process.env.MPESA_SHORTCODE
    const passkey = process.env.MPESA_PASSKEY
    const callbackUrl = process.env.MPESA_CALLBACK_URL

    if (!shortcode || !passkey) throw new Error('Missing shortcode or passkey in env')
    if (!callbackUrl) throw new Error('Missing MPESA_CALLBACK_URL in env')

    const timestamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64')

    const stkPayload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: amt,
      PartyA: msisdn,
      PartyB: shortcode,
      PhoneNumber: msisdn,
      CallBackURL: callbackUrl,
      AccountReference: 'EfarmerKE',
      TransactionDesc: 'Goat Purchase',
    }

    // 3) STK request
    const stkRes = await fetch('https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(stkPayload),
    })

    if (!stkRes.ok) {
      const errText = await stkRes.text().catch(() => '')
      throw new Error(`STK Push failed: ${stkRes.status} ${errText}`)
    }

    const data = await stkRes.json()
    const checkoutId = data?.CheckoutRequestID

    // 4) Ensure order exists / is linked to CheckoutRequestID (so polling works)
    if (checkoutId) {
      await dbConnect()

      const pm = paymentMethod || 'mpesa'

      // Case A: attach tracking to an existing order
      if (orderId && mongoose.Types.ObjectId.isValid(orderId)) {
        const setObj = {
          tracking: checkoutId,
          phone: msisdn,
          status: 'pending',
          paymentMethod: pm,
        }
        if (source) setObj.source = source
        if (transportMeta) setObj.transportMeta = transportMeta

        await Order.findByIdAndUpdate(orderId, { $set: setObj }, { new: true })
      } else {
        // Case B: upsert a minimal order by tracking id
        const safeTotal = Number.isFinite(Number(total)) && Number(total) > 0 ? Number(total) : amt
        const safeCart = Array.isArray(cart) ? cart : []

        const normalizedAddress =
          (address && String(address).trim()) ||
          [town, ward, constituency, county]
            .map((x) => String(x || '').trim())
            .filter(Boolean)
            .join(', ')

        // IMPORTANT:
        // - Put "insert-only" fields in $setOnInsert
        // - Put "always update" fields in $set
        // - NEVER duplicate same field in both
        const setOnInsert = {
          customerName: customerName || '',
          address: normalizedAddress || '',
          county: String(county || '').trim(),
          constituency: String(constituency || '').trim(),
          ward: String(ward || '').trim(),
          town: String(town || '').trim(),
          cart: safeCart,
          total: safeTotal,
          paid: 0,
          balance: safeTotal,
          placedAt: new Date(),
          inventoryDeducted: false,
        }
        if (source) setOnInsert.source = source
        else setOnInsert.source = 'catalog'

        if (transportMeta) setOnInsert.transportMeta = transportMeta

        const setObj = {
          phone: msisdn,
          paymentMethod: pm,
          status: 'pending', // ✅ only here (NOT in $setOnInsert)
        }

        await Order.findOneAndUpdate(
          { tracking: checkoutId },
          { $setOnInsert: setOnInsert, $set: setObj },
          { upsert: true, new: true }
        )
      }
    }

    return res.status(200).json(data)
  } catch (err) {
    console.error('M-Pesa initiation error:', err)
    return res.status(500).json({ error: err.message })
  }
}
