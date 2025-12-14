// pages/api/pay/mpesa/initiate.js
import { Buffer } from 'buffer'
import dbConnect from '../../../../lib/mongodb'
import Order from '../../../../models/Order'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: 'Method Not Allowed' })
  }

  // NOTE: do NOT log secrets in production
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

    // OPTIONAL but recommended (lets you link to an already-created order)
    orderId,

    // OPTIONAL order details (if you want initiate.js to create the order fully)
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

  if (!phone || !amount) {
    return res.status(400).json({ error: 'Missing phone or amount' })
  }

  // 1️⃣ Normalize MSISDN to 2547XXXXXXXX
  let msisdn = String(phone).trim()
  if (msisdn.startsWith('+')) msisdn = msisdn.slice(1)
  msisdn = msisdn.replace(/\D/g, '')
  if (msisdn.startsWith('0')) {
    msisdn = '254' + msisdn.slice(1)
  } else if (/^[17]\d{8}$/.test(msisdn)) {
    msisdn = '254' + msisdn
  }

  try {
    // 2️⃣ Get OAuth token (Production endpoint)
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

    // 3️⃣ Build STK Push payload
    const shortcode = process.env.MPESA_SHORTCODE
    const passkey = process.env.MPESA_PASSKEY
    const callbackUrl = process.env.MPESA_CALLBACK_URL

    if (!shortcode || !passkey) throw new Error('Missing shortcode or passkey in env')
    if (!callbackUrl) throw new Error('Missing MPESA_CALLBACK_URL in env')

    const timestamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14) // YYYYMMDDHHmmss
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

    // 4️⃣ Send STK Push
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

    // ✅ CRITICAL FIX:
    // ensure an Order exists with tracking = CheckoutRequestID
    const checkoutId = data?.CheckoutRequestID
    if (checkoutId) {
      await dbConnect()

      // If frontend already created an order, attach the tracking to it
      if (orderId && mongoose.Types.ObjectId.isValid(orderId)) {
        await Order.findByIdAndUpdate(
          orderId,
          {
            $set: {
              tracking: checkoutId,
              phone: msisdn,
              status: 'pending',
              paymentMethod: paymentMethod || 'mpesa',
              source: source || undefined,
              transportMeta: transportMeta || undefined,
            },
          },
          { new: true }
        )
      } else {
        // Otherwise create/update a minimal pending order so polling works
        const safeTotal = Number.isFinite(Number(total)) ? Number(total) : Number(amount)
        const safeCart = Array.isArray(cart) ? cart : []

        const normalizedAddress =
          address ||
          [String(town || '').trim(), String(ward || '').trim(), String(constituency || '').trim(), String(county || '').trim()]
            .filter(Boolean)
            .join(', ')

        await Order.findOneAndUpdate(
          { tracking: checkoutId },
          {
            $setOnInsert: {
              customerName: customerName || '',
              phone: msisdn,
              address: normalizedAddress || '',
              county: county || '',
              constituency: (constituency || '').trim(),
              ward: (ward || '').trim(),
              town: (town || '').trim(),
              cart: safeCart,
              total: safeTotal,
              paid: 0,
              balance: safeTotal,
              status: 'pending',
              placedAt: new Date(),
              paymentMethod: paymentMethod || 'mpesa',
              source: source || 'catalog',
              transportMeta: transportMeta || undefined,
              inventoryDeducted: false,
            },
            $set: {
              // keep these up to date if retried
              phone: msisdn,
              paymentMethod: paymentMethod || 'mpesa',
            },
          },
          { upsert: true, new: true }
        )
      }
    }

    // Return Safaricom response (includes CheckoutRequestID)
    return res.status(200).json(data)
  } catch (err) {
    console.error('M-Pesa initiation error:', err)
    return res.status(500).json({ error: err.message })
  }
}
