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

  await dbConnect()
  const normalized = email.trim().toLowerCase()
  if (await User.findOne({ email: normalized })) {
    return res.status(409).json({ error: 'Email already in use' })
  }

  // hash & create
  const hashed = await bcrypt.hash(password, 10)
  const verifyToken = nanoid(32)
  await User.create({
    name,
    email:       normalized,
    password:    hashed,
    verified:    false,
    verifyToken
  })

  // build verification link
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || ''
  const verifyLink = `${baseUrl}/verify?token=${verifyToken}`

  // attempt to send email if Infobip is configured
  const INFO_BASE = process.env.INFOBIP_BASE_URL
  const INFO_KEY  = process.env.INFOBIP_API_KEY
  const SENDER    = process.env.FROM_EMAIL

  if (INFO_BASE && INFO_KEY && SENDER) {
    try {
      // ensure protocol
      const url =
        INFO_BASE.startsWith('http')
          ? INFO_BASE
          : `https://${INFO_BASE}`

      await fetch(`${url}/email/3/send`, {
        method: 'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `App ${INFO_KEY}`
        },
        body: JSON.stringify({
          from:    SENDER,
          to:      [normalized],
          subject: 'Please verify your EfarmerKE account',
          html: `
            <p>Hi ${name},</p>
            <p>Welcome to EfarmerKE! Please verify your email by clicking below:</p>
            <p><a href="${verifyLink}">Verify my email</a></p>
            <p>If you did not sign up, you can safely ignore this.</p>
          `
        })
      })
    } catch (err) {
      console.warn('⚠️ Email send failed:', err.message)
      // we do _not_ block signup if email fails
    }
  } else {
    console.warn(
      '⚠️ Skipping email send; missing INFOBIP_BASE_URL, INFOBIP_API_KEY or FROM_EMAIL'
    )
  }

  // always return success
  return res
    .status(201)
    .json({
      message:
        'Registration successful! Please check your email to verify your account before logging in.'
    })
}
