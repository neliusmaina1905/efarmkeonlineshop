// pages/api/admin/auctions/[id]/pending-lots.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import Product from '../../../../../models/Product'
import mongoose from 'mongoose'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../../auth/[...nextauth]'

export default async function handler(req, res) {
  const { id } = req.query

  // only GET
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res
      .status(405)
      .json({ error: `Method ${req.method} Not Allowed` })
  }

  // require admin login
  const session = await getServerSession(req, res, authOptions)
  if (!session) {
    return res.status(401).json({ error: 'Not authenticated' })
  }

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid auction id' })
  }

  await dbConnect()

  const auction = await Auction.findById(id).lean()
  if (!auction) {
    return res.status(404).json({ error: 'Auction not found' })
  }

  const itemIds = Array.isArray(auction.items) ? auction.items : []
  const objectIds = itemIds
    .map((x) => {
      try {
        return new mongoose.Types.ObjectId(x)
      } catch {
        return null
      }
    })
    .filter(Boolean)

  if (!objectIds.length) {
    return res.status(200).json({ items: [] })
  }

  // Load ALL products in this auction…
  const products = await Product.find({
    _id: { $in: objectIds },
  }).lean()

  const items = []

  for (const p of products) {
    if (!Array.isArray(p.farmerUploads)) continue

    for (const fu of p.farmerUploads) {
      if (!fu) continue

      // only NOT approved and NOT removed
      if (fu.approved === true) continue
      if (fu.removed === true) continue
      if (!fu.imageUrl) continue

      items.push({
        _id: (
          fu._id ||
          fu.uploadId ||
          `${p._id}-${Math.random().toString(36).slice(2)}`
        ).toString(),
        productId: p._id.toString(),
        phone: fu.phone || '',
        imageUrl: fu.imageUrl,
        uploadedAt: fu.uploadedAt ? fu.uploadedAt.toISOString() : null,
      })
    }
  }

  return res.status(200).json({ items })
}
