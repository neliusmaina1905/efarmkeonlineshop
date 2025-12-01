// pages/api/auctions/[id]/farmer-link.js
import dbConnect from '../../../../lib/mongodb'
import Auction from '../../../../models/Auction'
import mongoose from 'mongoose'
import crypto from 'crypto'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../auth/[...nextauth]'

function normalizePhone(phone = '') {
  // digits only, e.g. "2547xxxxxxxx"
  return phone.replace(/\D+/g, '')
}

export default async function handler(req, res) {
  const { id } = req.query

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res
      .status(405)
      .json({ error: `Method ${req.method} Not Allowed` })
  }

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid auction id' })
  }

  const session = await getServerSession(req, res, authOptions)
  const role = session?.user?.role || 'guest'
  if (!['admin', 'subadmin'].includes(role)) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const { farmerName = '', phone } = req.body || {}
  if (!phone || typeof phone !== 'string') {
    return res
      .status(400)
      .json({ error: 'Phone number is required' })
  }

  const normalizedPhone = normalizePhone(phone)
  if (!normalizedPhone) {
    return res
      .status(400)
      .json({ error: 'Phone number is invalid' })
  }

  await dbConnect()

  const auction = await Auction.findById(id)
  if (!auction) {
    return res.status(404).json({ error: 'Auction not found' })
  }

  // generate a random token for this farmer upload link
  const token = crypto.randomBytes(24).toString('hex')

  // e.g. 7-day expiry – adjust if you want a different window
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

  const linkDoc = {
    phone: normalizedPhone,
    token,
    status: 'pending',   // matches enum ['pending','used','revoked']
    createdAt: new Date(),
    expiresAt,
    // NOTE: farmerName is *not* part of FarmerUploadLinkSchema;
    // if you want it stored, add it to the schema first.
  }

  if (!Array.isArray(auction.farmerUploadLinks)) {
    auction.farmerUploadLinks = []
  }

  auction.farmerUploadLinks.push(linkDoc)
  await auction.save()

  const proto = req.headers['x-forwarded-proto'] || 'http'
  const host = req.headers.host
  const base =
    process.env.NEXT_PUBLIC_BASE_URL || `${proto}://${host}`

  const uploadUrl = `${base}/farmer/auction-upload/${token}`

  return res.status(201).json({
    ok: true,
    uploadUrl,
    token,          // useful if you ever want it in UI
    farmerName: farmerName.trim(),
    phone: normalizedPhone,
  })
}
