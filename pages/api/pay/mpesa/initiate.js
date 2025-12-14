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

    orderId,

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

  // Normalize MSISDN to 2547XXXXXXXX
  let msisdn = String(phone).trim()
  if (msisdn.startsWith('+')) msisdn = msisdn.slice(1)
  msisdn = msisdn.replace(/\D/g, '')
  if (msisdn.startsWith('0')) {
    msisdn = '254' + msisdn.slice(1)
  } else if (/^[17]\d{8}$/.test(msisdn)) {
    msisdn = '254' + msisdn
  }

  try {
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
      Amount: Number(amount),
      PartyA: msisdn,
      PartyB: shortcode,
      PhoneNumber: msisdn,
      CallBackURL: callbackUrl,
      AccountReference: 'EfarmerKE',
      TransactionDesc: 'Goat Purchase',
    }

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
    if (checkoutId) {
      await dbConnect()

      // Case A: attach tracking to an existing order
      if (orderId && mongoose.Types.ObjectId.isValid(orderId)) {
        const $set = {
          tracking: checkoutId,
          phone: msisdn,
          status: 'pending',
          paymentMethod: paymentMethod || 'mpesa',
        }

        // only set these if actually provided (avoid undefined writes)
        if (source) $set.source = source
        if (transportMeta) $set.transportMeta = transportMeta

        await Order.findByIdAndUpdate(orderId, { $set }, { new: true })
      } else {
        // Case B: create minimal order so polling works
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
            // NOTE: do NOT duplicate fields between $setOnInsert and $set
            $setOnInsert: {
              customerName: customerName || '',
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
              source: source || 'catalog',
              transportMeta: transportMeta || undefined,
              inventoryDeducted: false,
            },
            $set: {
              phone: msisdn,
              paymentMethod: paymentMethod || 'mpesa',
              status: 'pending',
            },
          },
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
