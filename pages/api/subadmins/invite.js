// pages/api/subadmins/invite.js
import crypto from 'crypto'
import dbConnect from '../../../lib/mongodb'
import SubadminInvite from '../../../models/SubadminInvite'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../auth/[...nextauth]'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  await dbConnect()

  // --- AUTH: allow ADMIN_BYPASS like other admin APIs ---
  const bypass = process.env.ADMIN_BYPASS === 'true'
  if (!bypass) {
    const session = await getServerSession(req, res, authOptions)
    if (!session || session.user?.role !== 'admin') {
      return res.status(401).json({ error: 'Unauthorized' })
    }
  }

  const { email } = req.body || {}
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email is required' })
  }

  try {
    const token = crypto.randomBytes(24).toString('hex')

    // optional: make invites expire after 7 days
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

    await SubadminInvite.create({
      email,
      token,
      role: 'subadmin',
      expiresAt,
    })

    // ----- Build base URL safely -----
    let baseUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_BASE_URL || ''

    if (!baseUrl && process.env.VERCEL_URL) {
      baseUrl = process.env.VERCEL_URL.startsWith('http')
        ? process.env.VERCEL_URL
        : `https://${process.env.VERCEL_URL}`
    }

    // fallback for local dev
    if (!baseUrl) {
      baseUrl = 'http://localhost:3000'
    }

    const inviteUrl = `${baseUrl}/subadmin/register?token=${token}`

    return res.status(201).json({ inviteUrl })
  } catch (e) {
    console.error('Invite error:', e)
    return res.status(500).json({ error: 'Server error' })
  }
}
