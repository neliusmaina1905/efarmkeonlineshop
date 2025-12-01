import dbConnect from '../../../../lib/mongodb'
import Auction from '../../../../models/Auction'
import mongoose from 'mongoose'
import crypto from 'crypto'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../auth/[...nextauth]'

export default async function handler(req, res) {
  const { id } = req.query

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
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
    return res.status(400).json({ error: 'Phone number is required' })
  }

  const normalizedPhone = phone.replace(/\s+/g, '')

  await dbConnect()

  const auction = await Auction.findById(id)
  if (!auction) {
    return res.status(404).json({ error: 'Auction not found' })
  }

  const token = crypto.randomBytes(24).toString('hex')

  const linkDoc = {
    _id: new mongoose.Types.ObjectId(),
    token,
    farmerName: farmerName.trim(),
    phone: normalizedPhone,
    status: 'active',
    createdAt: new Date(),
  }

  if (!Array.isArray(auction.farmerLinks)) {
    auction.farmerLinks = []
  }
  auction.farmerLinks.push(linkDoc)
  await auction.save()

  const proto = req.headers['x-forwarded-proto'] || 'http'
  const host  = req.headers.host
  const base  = process.env.NEXT_PUBLIC_BASE_URL || `${proto}://${host}`

  const uploadUrl = `${base}/farmer/auction-upload/${token}`

  return res.status(201).json({
    ok: true,
    uploadUrl,
    linkId: linkDoc._id.toString(),
  })
}
