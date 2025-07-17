// pages/api/users/index.js

import dbConnect from '../../../lib/mongodb'
import User from '../../../models/User'
import bcrypt from 'bcryptjs'
import { nanoid } from 'nanoid'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  const { name, email, password } = req.body || {}
  if (!name || !email || !password) {
    return res
      .status(400)
      .json({ error: 'Name, email & password required' })
  }

  // Make sure your env vars exist
  const BASE = process.env.INFOBIP_BASE_URL
  const KEY  = process.env.INFOBIP_API_KEY
  const SENDER = process.env.FROM_EMAIL
  if (!BASE || !KEY || !SENDER) {
    console.error('Missing Infobip env vars')
    return res
      .status(500)
      .json({ error: 'Email service not configured.' })
  }

  try {
    await dbConnect()

    const normalized = email.trim().toLowerCase()
    if (await User.findOne({ email: normalized })) {
      return res.status(409).json({ error: 'Email already in use' })
    }

    const hashed = await bcrypt.hash(password, 10)
    const verifyToken = nanoid(32)

    await User.create({
      name,
      email:    normalized,
      password: hashed,
      verified: false,
      verifyToken
    })

    // Build the full Infobip endpoint
    const baseUrl = BASE.startsWith('http')
      ? BASE
      : `https://${BASE}`
    const infobipUrl = `${baseUrl}/email/3/send`

    // The link your users will click:
    const verifyLink = `${process.env.NEXT_PUBLIC_BASE_URL}/verify?token=${verifyToken}`

    const payload = {
      from:    SENDER,
      to:      [normalized],
      subject: 'Verify your EfarmerKE email address',
      html: `
        <p>Hi ${name},</p>
        <p>Thanks for signing up at EfarmerKE!</p>
        <p><a href="${verifyLink}">Click here to verify your email</a>.</p>
        <p>If you didn’t sign up, just ignore this message.</p>
      `
    }

    const infobipRes = await fetch(infobipUrl, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `App ${KEY}`
      },
      body: JSON.stringify(payload)
    })

    if (!infobipRes.ok) {
      const errText = await infobipRes.text()
      console.error('Infobip API error', infobipRes.status, errText)
      throw new Error('Failed to send verification email')
    }

    return res
      .status(201)
      .json({
        message:
          'Registration successful! Please check your inbox and verify your email before logging in.'
      })

  } catch (err) {
    console.error('Signup error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
