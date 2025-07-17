// pages/api/users/index.js

import dbConnect from '../../../lib/mongodb'
import User from '../../../models/User'
import bcrypt from 'bcryptjs'
import { nanoid } from 'nanoid'
import sendEmail from '../../../lib/sendEmail'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end('Method Not Allowed')
  }

  const { name, email, password } = req.body || {}
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email & password required' })
  }

  try {
    await dbConnect()

    // Normalize and check for existing user
    const normalized = email.toLowerCase()
    if (await User.findOne({ email: normalized })) {
      return res.status(409).json({ error: 'Email already in use' })
    }

    // Hash password
    const hashed = await bcrypt.hash(password, 10)

    // Generate a verification token
    const verifyToken = nanoid(32)

    // Create user (unverified)
    await User.create({
      name,
      email:       normalized,
      password:    hashed,
      verified:    false,
      verifyToken
    })

    // Send verification email
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://your-domain.com'
    const verifyUrl = `${baseUrl}/verify?token=${verifyToken}`
    await sendEmail({
      to:      normalized,
      subject: 'Verify your EfarmerKE email',
      html:    `
        <p>Hi ${name},</p>
        <p>Thanks for signing up at EfarmerKE!</p>
        <p>Please verify your email by clicking the link below:</p>
        <p><a href="${verifyUrl}">Verify email</a></p>
        <p>If you didn’t sign up, you can ignore this message.</p>
      `
    })

    // Respond that verification email has been sent
    return res
      .status(201)
      .json({ message: 'Verification email sent. Please check your inbox.' })
  } catch (err) {
    console.error('Signup error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
