// pages/api/admin/products/[id]/approve.js
import dbConnect from '../../../../../lib/mongodb'
import Product from '../../../../../models/Product'
import mongoose from 'mongoose'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../../auth/[...nextauth]'

export default async function handler(req, res) {
  const { id } = req.query

  // Only POST allowed
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res
      .status(405)
      .json({ error: `Method ${req.method} Not Allowed` })
  }

  // Require a logged-in user (admin / subadmin from UI)
  const session = await getServerSession(req, res, authOptions)
  if (!session) {
    return res.status(401).json({ error: 'Not authenticated' })
  }

  const { productId: bodyProductId, uploadId } = req.body || {}

  // Allow product id from either URL ([id]) or body.productId
  const productId = bodyProductId || id

  if (!mongoose.isValidObjectId(productId)) {
    return res.status(400).json({ error: 'Invalid product id' })
  }
  if (!uploadId) {
    return res.status(400).json({ error: 'uploadId is required.' })
  }

  await dbConnect()

  const product = await Product.findById(productId)
  if (!product) {
    return res.status(404).json({ error: 'Product not found' })
  }

  // Ensure farmerUploads array exists
  const uploads = Array.isArray(product.farmerUploads)
    ? product.farmerUploads
    : []

  // Try Mongoose subdoc helper first, then manual search as fallback
  let upload = typeof uploads.id === 'function'
    ? uploads.id(uploadId)
    : null

  if (!upload) {
    upload = uploads.find(
      (u) => u && u._id && String(u._id) === String(uploadId)
    )
  }

  if (!upload) {
    return res.status(404).json({ error: 'Farmer upload not found' })
  }

  // 1) Mark this farmer upload as approved
  upload.approved = true

  // 2) Optionally add its image to product.images (for detail page carousel)
  if (upload.imageUrl) {
    product.images = product.images || []
    if (!product.images.includes(upload.imageUrl)) {
      product.images.push(upload.imageUrl)
    }
  }

  // Make sure Mongoose sees the nested change
  product.markModified('farmerUploads')

  await product.save()

  return res.status(200).json({
    ok: true,
    productId: product._id.toString(),
    uploadId: upload._id?.toString() || uploadId,
    imageUrl: upload.imageUrl || null,
  })
}
