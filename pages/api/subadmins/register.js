// pages/api/subadmins/register.js
import dbConnect from '../../../lib/mongodb'
import SubadminInvite from '../../../models/SubadminInvite'
import User from '../../../models/User'
import bcrypt from 'bcryptjs'

export default async function handler(req, res) {
  await dbConnect()

  // ---------- VALIDATE INVITE (GET) ----------
  if (req.method === 'GET') {
    const { token } = req.query || {}

    if (!token || typeof token !== 'string') {
      return res.status(400).json({ error: 'Missing invite token' })
    }

    try {
      const invite = await SubadminInvite.findOne({ token }).lean()
      if (!invite) {
        return res.status(404).json({ error: 'Invite not found' })
      }

      if (invite.used) {
        return res.status(410).json({ error: 'Invite already used' })
      }
      if (invite.expiresAt && invite.expiresAt < new Date()) {
        return res.status(410).json({ error: 'Invite has expired' })
      }

      return res.status(200).json({ email: invite.email })
    } catch (err) {
      console.error('GET /api/subadmins/register error:', err)
      return res
        .status(500)
        .json({ error: err.message || 'Server error (GET)' })
    }
  }

  // ---------- CREATE SUB-ADMIN (POST) ----------
  if (req.method === 'POST') {
    const { token, name, phone, password } = req.body || {}

    if (!token || typeof token !== 'string') {
      return res.status(400).json({ error: 'Missing invite token' })
    }
    if (!password || password.length < 6) {
      return res
        .status(400)
        .json({ error: 'Password must be at least 6 characters' })
    }

    try {
      const invite = await SubadminInvite.findOne({ token })
      if (!invite) {
        return res.status(404).json({ error: 'Invite not found' })
      }

      if (invite.used) {
        return res.status(410).json({ error: 'Invite already used' })
      }
      if (invite.expiresAt && invite.expiresAt < new Date()) {
        return res.status(410).json({ error: 'Invite has expired' })
      }

      // Check if a user with this email already exists
      const existing = await User.findOne({ email: invite.email })
      if (existing) {
        return res
          .status(409)
          .json({ error: 'An account with this email already exists' })
      }

      const hash = await bcrypt.hash(password, 10)

      // Build a user payload that adapts to your schema
      const payload = {
        name: name || invite.email.split('@')[0],
        email: invite.email,
        role: 'subadmin',
      }

      // Add phone only if your schema defines it
      if (User.schema.paths.phone) {
        payload.phone = phone || null
      }

      // Handle different password field names safely
      if (User.schema.paths.passwordHash) {
        // many apps use "passwordHash"
        payload.passwordHash = hash
      }
      if (User.schema.paths.password) {
        // if your schema uses "password", we store the hash there
        payload.password = hash
      }

      const user = await User.create(payload)

      invite.used = true
      invite.usedAt = new Date()
      await invite.save()

      return res.status(201).json({
        ok: true,
        userId: user._id.toString(),
        email: user.email,
      })
    } catch (err) {
      console.error('POST /api/subadmins/register error:', err)

      let message = err.message || 'Server error (POST)'
      if (err.name === 'ValidationError' && err.errors) {
        message = Object.values(err.errors)
          .map(e => e.message)
          .join('; ')
      }

      return res.status(500).json({ error: message })
    }
  }

  res.setHeader('Allow', ['GET', 'POST'])
  return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
}
