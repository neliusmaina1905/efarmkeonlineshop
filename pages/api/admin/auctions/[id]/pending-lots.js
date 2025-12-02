// pages/api/admin/auctions/[id]/pending-lots.js
import dbConnect from '../../../../../lib/mongodb'
import Product from '../../../../../models/Product'
import Auction from '../../../../../models/Auction'
import mongoose from 'mongoose'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../../auth/[...nextauth]'

export default async function handler(req, res) {
  const { id } = req.query

  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res
      .status(405)
      .json({ error: `Method ${req.method} Not Allowed` })
  }

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid auction id' })
  }

  const session = await getServerSession(req, res, authOptions)
  const role = session?.user?.role || 'guest'
  // you can allow subadmin too if you want
  if (!['admin', 'subadmin'].includes(role)) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  await dbConnect()

  const auction = await Auction.findById(id).select('_id title')
  if (!auction) {
    return res.status(404).json({ error: 'Auction not found' })
  }

  const lots = await Product.find({
    auction: id,
    approved: false,
    archived: { $ne: true },
  })
    .sort({ createdAt: -1 })
    .lean()

  const items = lots.map(p => ({
    _id: p._id.toString(),
    name: p.name,
    price: p.price,
    gender: p.gender,
    ageRange: p.ageRange,
    description: p.description || '',
    images: p.images || [],
    farmerPhone: p.farmer?.phone || '',
    createdAt: p.createdAt,
  }))

  return res.status(200).json({
    auctionId: auction._id.toString(),
    auctionTitle: auction.title,
    items,
  })
}
