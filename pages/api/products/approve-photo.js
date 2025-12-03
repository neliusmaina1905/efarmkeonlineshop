// pages/api/products/approve-photo.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
import mongoose from 'mongoose'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../auth/[...nextauth]'

export default async function handler(req, res) {
  // Only POST allowed
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res
      .status(405)
      .json({ error: `Method ${req.method} Not Allowed` })
  }

  // Require logged-in user
  const session = await getServerSession(req, res, authOptions)
  if (!session) {
    return res.status(401).json({ error: 'Not authenticated' })
  }

  const { productId, uploadId } = req.body || {}

  if (!uploadId) {
    return res.status(400).json({ error: 'uploadId is required.' })
  }

  await dbConnect()

  let product = null

  // 1) Try to find by productId (fast path)
  if (productId && mongoose.isValidObjectId(productId)) {
    product = await Product.findById(productId)
  }

  // 2) If not found or upload not in that product, fall back:
  //    look for any product that has this uploadId in farmerUploads
  if (!product) {
    product = await Product.findOne({ 'farmerUploads._id': uploadId })
  }

  if (!product) {
    return res
      .status(404)
      .json({ error: 'Product not found for this upload' })
  }

  const uploads = Array.isArray(product.farmerUploads)
    ? product.farmerUploads
    : []

  // Try Mongoose subdoc helper first
  let upload =
    typeof uploads.id === 'function' ? uploads.id(uploadId) : null

  // Fallback manual search
  if (!upload) {
    upload = uploads.find(
      (u) => u && u._id && String(u._id) === String(uploadId)
    )
  }

  if (!upload) {
    return res.status(404).json({ error: 'Farmer upload not found' })
  }

  // 1) Mark as approved
  upload.approved = true

  // 2) Attach image to product.images if present
  if (upload.imageUrl) {
    product.images = product.images || []
    if (!product.images.includes(upload.imageUrl)) {
      product.images.push(upload.imageUrl)
    }
  }

  product.markModified('farmerUploads')
  await product.save()

  return res.status(200).json({
    ok: true,
    productId: product._id.toString(),
    uploadId: upload._id?.toString() || uploadId,
    imageUrl: upload.imageUrl || null,
  })
}
