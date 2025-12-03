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

  const { productId, uploadId, phone, imageUrl, uploadedAt } = req.body || {}

  if (!uploadId) {
    return res.status(400).json({ error: 'uploadId is required.' })
  }

  await dbConnect()

  let product = null

  // 1) Fast path: if we have productId, just load that product
  if (productId) {
    try {
      product = await Product.findById(productId)
    } catch {
      product = null
    }
  }

  // 2) Fallback: no productId (or not found) → try to locate by existing farmerUploads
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

  // Try Mongoose subdocument helper first
  let upload =
    typeof uploads.id === 'function' ? uploads.id(uploadId) : null

  // Manual search by id / uploadId / phone / imageUrl
  if (!upload) {
    upload = uploads.find((u) => {
      if (!u) return false
      const idMatches =
        (u._id && String(u._id) === String(uploadId)) ||
        (u.uploadId && String(u.uploadId) === String(uploadId))
      const phoneMatches = phone && u.phone && u.phone === phone
      const imageMatches =
        imageUrl && u.imageUrl && u.imageUrl === imageUrl
      return idMatches || phoneMatches || imageMatches
    })
  }

  // If still not found, create a new farmer upload entry
  if (!upload) {
    const newUploadId = mongoose.isValidObjectId(uploadId)
      ? uploadId
      : new mongoose.Types.ObjectId()

    const newUpload = {
      _id: newUploadId,
      uploadId,
      phone: phone || null,
      imageUrl: imageUrl || null,
      uploadedAt: uploadedAt ? new Date(uploadedAt) : new Date(),
      approved: true,
    }

    uploads.push(newUpload)
    product.farmerUploads = uploads
    upload = newUpload
  } else {
    // Already existed → just mark approved
    upload.approved = true
  }

  // Ensure product.images includes this image
  if (upload.imageUrl) {
    if (!Array.isArray(product.images)) {
      product.images = []
    }
    if (!product.images.includes(upload.imageUrl)) {
      product.images.push(upload.imageUrl)
    }
  }

  product.markModified('farmerUploads')
  await product.save()

  return res.status(200).json({
    ok: true,
    productId: product._id.toString(),
    uploadId: upload._id ? upload._id.toString() : uploadId,
    imageUrl: upload.imageUrl || null,
  })
}
