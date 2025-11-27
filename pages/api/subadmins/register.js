// pages/api/subadmins/register.js
import dbConnect from '../../../lib/mongodb'
import SubadminInvite from '../../../models/SubadminInvite'
import User from '../../../models/User'
import bcrypt from 'bcryptjs'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  await dbConnect()

  const { token, name, email, password } = req.body || {}

  if (!token || typeof token !== 'string') {
    return res.status(400).json({ error: 'Missing invite token' })
  }
  if (!name || typeof name !== 'string') {
    return res.status(400).json({ error: 'Name is required' })
  }
  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'Valid email is required' })
  }
  if (!password || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' })
  }

  try {
    const invite = await SubadminInvite.findOne({ token }).lean()
    if (!invite) {
      return res.status(400).json({ error: 'Invalid or expired invite token' })
    }
    if (invite.used) {
      return res.status(400).json({ error: 'This invite link has already been used' })
    }

    // enforce same email as in invite
    if (invite.email.toLowerCase() !== email.toLowerCase()) {
      return res.status(400).json({
        error: `This invite is for ${invite.email}. Please use that email.`,
      })
    }

    // make sure user doesn't already exist
    const existing = await User.findOne({ email: email.toLowerCase() })
    if (existing) {
      return res.status(400).json({
        error: 'An account with this email already exists. Please log in instead.',
      })
    }

    const hashed = await bcrypt.hash(password, 10)

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password: hashed,
      role: 'subadmin',
    })

    await SubadminInvite.updateOne(
      { token },
      { $set: { used: true } }
    )

    return res.status(201).json({
      ok: true,
      message: 'Sub-admin account created. You can now log in.',
      userId: user._id.toString(),
    })
  } catch (e) {
    console.error('POST /api/subadmins/register error:', e)
    return res.status(500).json({ error: 'Server error' })
  }
}
