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

  try {
    await dbConnect()

    // Normalize & ensure uniqueness
    const normalized = email.toLowerCase()
    if (await User.findOne({ email: normalized })) {
      return res.status(409).json({ error: 'Email already in use' })
    }

    // Hash password
    const hashed = await bcrypt.hash(password, 10)

    // Generate verification token
    const verifyToken = nanoid(32)

    // Create unverified user
    await User.create({
      name,
      email:    normalized,
      password: hashed,
      verified: false,
      verifyToken
    })

    // Build Infobip email endpoint
    const base = process.env.INFIBIP_BASE_URL.startsWith('http')
      ? process.env.INFIBIP_BASE_URL
      : `https://${process.env.INFIBIP_BASE_URL}`
    const infobipUrl = `${base}/email/3/send`

    // Verification link
    const verifyLink = `${process.env.NEXT_PUBLIC_BASE_URL}/verify?token=${verifyToken}`

    // Email payload
    const payload = {
      from:    process.env.FROM_EMAIL,
      to:      [normalized],
      subject: 'Verify your EfarmerKE email address',
      html: `
        <p>Hi ${name},</p>
        <p>Thanks for signing up at EfarmerKE!</p>
        <p>Please verify your email by clicking below:</p>
        <p><a href="${verifyLink}">Verify my email</a></p>
        <p>If you did not sign up, please ignore this email.</p>
      `
    }

    // Send via built‑in fetch (Node 18+)
    const infobipRes = await fetch(infobipUrl, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `App ${process.env.INFIBIP_API_KEY}`
      },
      body: JSON.stringify(payload)
    })

    if (!infobipRes.ok) {
      const text = await infobipRes.text()
      console.error('Infobip error:', infobipRes.status, text)
      throw new Error('Failed to send verification email')
    }

    return res
      .status(201)
      .json({
        message:
          'Registration successful! Please check your email to verify your account.',
      })
  } catch (err) {
    console.error('Signup error:', err)
    return res
      .status(500)
      .json({ error: 'Internal server error' })
  }
}
