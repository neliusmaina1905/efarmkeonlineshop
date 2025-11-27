// pages/api/subadmin/auctions/[id]/farmers.js
import mongoose from 'mongoose'
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import FarmerEntry from '../../../../../models/FarmerEntry'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../../auth/[...nextauth]'

const isId = mongoose.isValidObjectId

export default async function handler(req, res) {
  const { id } = req.query

  if (!isId(id)) {
    return res.status(400).json({ error: 'Invalid auction id' })
  }

  // Only logged-in admins / sub-admins can use this endpoint
  const session = await getServerSession(req, res, authOptions)
  if (!session || !['admin', 'subadmin'].includes(session.user?.role)) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  await dbConnect()

  if (req.method === 'POST') {
    try {
      const { farmerName, farmerPhone, constituency, ward, goatsSupplied } =
        req.body || {}

      if (!farmerName || typeof farmerName !== 'string') {
        return res.status(400).json({ error: 'farmerName is required' })
      }
      if (!farmerPhone || typeof farmerPhone !== 'string') {
        return res.status(400).json({ error: 'farmerPhone is required' })
      }
      const numGoats = Number(goatsSupplied)
      if (!numGoats || Number.isNaN(numGoats) || numGoats <= 0) {
        return res
          .status(400)
          .json({ error: 'goatsSupplied must be a positive number' })
      }

      const auction = await Auction.findById(id)
      if (!auction) {
        return res.status(404).json({ error: 'Auction not found' })
      }

      // 1) Create farmer entry record
      const entry = await FarmerEntry.create({
        auction: auction._id,
        farmerName,
        farmerPhone,
        constituency: constituency || '',
        ward: ward || '',
        goatsSupplied: numGoats,
        createdByUserId: session.user?.id || null,
      })

      // 2) Increment total goats counter on the auction (for marketplace)
      auction.totalGoatsSupplied += numGoats
      await auction.save()

      return res.status(201).json({
        ok: true,
        farmerEntry: {
          id: entry._id.toString(),
          farmerName: entry.farmerName,
          farmerPhone: entry.farmerPhone,
          constituency: entry.constituency,
          ward: entry.ward,
          goatsSupplied: entry.goatsSupplied,
        },
        totalGoatsSupplied: auction.totalGoatsSupplied,
      })
    } catch (err) {
      console.error('POST /api/subadmin/auctions/[id]/farmers error:', err)
      return res.status(500).json({ error: 'Server error' })
    }
  }

  res.setHeader('Allow', ['POST'])
  return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
}
