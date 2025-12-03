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

  // 1) Prefer direct lookup by productId when provided
  if (productId && mongoose.isValidObjectId(productId)) {
    try {
      product = await Product.findById(productId)
    } catch {
      product = null
    }
  }

  // 2) Fallback: locate product by farmerUploads._id / farmerUploads.uploadId
  if (!product) {
    const queries = []

    if (mongoose.isValidObjectId(uploadId)) {
      queries.push({ 'farmerUploads._id': uploadId })
    }

    // For older records that may have uploadId stored explicitly
    queries.push({ 'farmerUploads.uploadId': uploadId })

    product = await Product.findOne({ $or: queries })
  }

  if (!product) {
    return res
      .status(404)
      .json({ error: 'Product not found for this upload' })
  }

  const uploads = Array.isArray(product.farmerUploads)
    ? product.farmerUploads
    : []

  let upload = null

  // 3) Try Mongoose subdocument helper when uploadId is a valid ObjectId
  if (mongoose.isValidObjectId(uploadId) && typeof uploads.id === 'function') {
    upload = uploads.id(uploadId)
  }

  // 4) Manual search by _id / uploadId / phone / imageUrl
  if (!upload) {
    upload = uploads.find((u) => {
      if (!u) return false

      const sameSubdocId =
        u._id && String(u._id) === String(uploadId)

      const sameUploadId =
        u.uploadId && String(u.uploadId) === String(uploadId)

      const sameImage =
        imageUrl && u.imageUrl && u.imageUrl === imageUrl

      const samePhone =
        phone && u.phone && u.phone === phone

      return sameSubdocId || sameUploadId || (sameImage && samePhone)
    })
  }

  // 5) If still not found, create a new upload entry (rare – mostly for legacy data)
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
      removed: false, // <-- ensure new uploads are marked not removed
    }

    uploads.push(newUpload)
    product.farmerUploads = uploads
    upload = newUpload
  } else {
    // Already existed → just mark approved and sync basic fields
    upload.approved = true
    upload.removed = false // <-- clear any removed flag when re-approving

    if (phone && !upload.phone) upload.phone = phone
    if (imageUrl && !upload.imageUrl) upload.imageUrl = imageUrl
    if (uploadedAt && !upload.uploadedAt) {
      upload.uploadedAt = new Date(uploadedAt)
    }
  }

  // 6) Ensure product.images includes this image
  if (upload.imageUrl) {
    if (!Array.isArray(product.images)) {
      product.images = []
    }
    if (!product.images.includes(upload.imageUrl)) {
      product.images.push(upload.imageUrl)
    }
  }

  // 7) Save changes
  product.markModified('farmerUploads')
  await product.save()

  return res.status(200).json({
    ok: true,
    productId: product._id.toString(),
    uploadId: upload._id ? upload._id.toString() : uploadId,
    imageUrl: upload.imageUrl || null,
  })
}
