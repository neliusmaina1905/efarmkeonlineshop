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
  // allow admin and subadmin to review pending farmer uploads
  if (!['admin', 'subadmin'].includes(role)) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  await dbConnect()

  const auction = await Auction.findById(id).select('_id title')
  if (!auction) {
    return res.status(404).json({ error: 'Auction not found' })
  }

  // 🔹 Get all auction products (we only care about their farmerUploads)
  const products = await Product.find({
    auction: auction._id,
    source: 'auction',
  })
    .select('farmerUploads')
    .lean()

  // 🔹 Flatten all unapproved farmerUploads into a simple list
  const items = []

  for (const p of products) {
    const prodId = p._id.toString()
    const uploads = Array.isArray(p.farmerUploads)
      ? p.farmerUploads
      : []

    uploads.forEach((upload, idx) => {
      if (!upload) return
      // only PENDING ones
      if (upload.approved === true) return

      // make sure we have some stable id for the upload
      const uploadId =
        upload._id
          ? upload._id.toString()
          : `${prodId}::${idx}`

      items.push({
        _id: uploadId,                 // id of this farmerUploads entry (or synthetic)
        productId: prodId,             // parent product
        imageUrl: upload.imageUrl || '',
        phone: upload.phone || '',
        uploadedAt: upload.uploadedAt || null,
      })
    })
  }

  return res.status(200).json({
    auctionId: auction._id.toString(),
    auctionTitle: auction.title,
    items,
  })
}
