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

  const {
    productId,
    uploadId,
    phone,
    imageUrl,
    uploadedAt,
  } = req.body || {}

  if (!uploadId) {
    return res.status(400).json({ error: 'uploadId is required.' })
  }

  await dbConnect()

  // JS version (no type annotation)
  let product = null

  // 1) Try to find by productId (fast path)
  if (productId && mongoose.isValidObjectId(productId)) {
    product = await Product.findById(productId)
  }

  // 2) If not found, fall back: search by uploadId in any product
  if (!product) {
    product = await Product.findOne({
      $or: [
        { 'farmerUploads._id': uploadId },
        { 'farmerUploads.uploadId': uploadId },
      ],
    })
  }

  if (!product) {
    return res
      .status(404)
      .json({ error: 'Product not found for this upload' })
  }

  const uploads = Array.isArray(product.farmerUploads)
    ? product.farmerUploads
    : []

  // --- try to locate an existing upload subdocument -----------------
  let upload =
    typeof uploads.id === 'function' ? uploads.id(uploadId) : null

  if (!upload) {
    upload = uploads.find((u) => {
      if (!u) return false
      const idMatches =
        (u._id && String(u._id) === String(uploadId)) ||
        (u.uploadId && String(u.uploadId) === String(uploadId))
      const imageMatches =
        imageUrl && u.imageUrl && u.imageUrl === imageUrl
      const phoneMatches = phone && u.phone && u.phone === phone
      return idMatches || imageMatches || phoneMatches
    })
  }

  // --- if still not found, create a new farmer upload entry ---------
  if (!upload) {
    const newUploadId = mongoose.isValidObjectId(uploadId)
      ? uploadId
      : new mongoose.Types.ObjectId()

    const newUpload = {
      _id: newUploadId,
      uploadId: uploadId,
      phone: phone || null,
      imageUrl: imageUrl || null,
      uploadedAt: uploadedAt ? new Date(uploadedAt) : new Date(),
      approved: true,
    }

    uploads.push(newUpload)
    product.farmerUploads = uploads
    upload = newUpload
  } else {
    // already existed → just mark approved
    upload.approved = true
  }

  // 2) Ensure product.images includes this image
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
