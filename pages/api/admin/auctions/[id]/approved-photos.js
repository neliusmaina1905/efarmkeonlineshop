// pages/api/admin/auctions/[id]/approved-photos.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import Product from '../../../../../models/Product'
import mongoose from 'mongoose'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../../auth/[...nextauth]'

export default async function handler(req, res) {
  const { id } = req.query

  // Only GET allowed
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res
      .status(405)
      .json({ error: `Method ${req.method} Not Allowed` })
  }

  // Require admin login
  const session = await getServerSession(req, res, authOptions)
  if (!session) {
    return res.status(401).json({ error: 'Not authenticated' })
  }

  // Validate auction id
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

  const products = await Product.find({ _id: { $in: objectIds } }).lean()
  const items = []

  for (const p of products) {
    if (!Array.isArray(p.farmerUploads)) continue

    p.farmerUploads.forEach((fu, idx) => {
      if (!fu) return
      if (!fu.imageUrl) return

      // Only approved + not removed
      if (fu.approved === true && fu.removed !== true) {
        // Safe key for this upload
        let uploadKey = null

        if (fu._id && typeof fu._id.toString === 'function') {
          uploadKey = fu._id.toString()
        } else if (fu.uploadId) {
          uploadKey = String(fu.uploadId)
        } else {
          const baseId =
            (p._id &&
              typeof p._id.toString === 'function' &&
              p._id.toString()) ||
            String(p._id || 'upload')
          uploadKey = `${baseId}-${idx}`
        }

        items.push({
          _id: uploadKey,
          productId: p._id.toString(),
          phone: fu.phone || '',
          imageUrl: fu.imageUrl,
          uploadedAt: fu.uploadedAt
            ? fu.uploadedAt.toISOString()
            : null,
        })
      }
    })
  }

  return res.status(200).json({ items })
}
