// pages/api/products/approve-photo.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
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

  const { productId, uploadId, phone, imageUrl } = req.body || {}

  if (!uploadId) {
    return res.status(400).json({ error: 'uploadId is required.' })
  }

  await dbConnect()

  let product = null

  // 1) Fast path: if we have productId, try that first
  if (productId) {
    try {
      product = await Product.findById(productId)
    } catch {
      product = null
    }

    if (
      product &&
      Array.isArray(product.farmerUploads) &&
      !product.farmerUploads.some(
        (u) =>
          u &&
          ((u._id && String(u._id) === String(uploadId)) ||
            (u.uploadId && String(u.uploadId) === String(uploadId)))
      )
    ) {
      // product found, but it doesn't have this upload – force fallback search
      product = null
    }
  }

  // 2) Fallback: find product by uploadId anywhere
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

  // Try standard subdocument lookup first
  let upload =
    typeof uploads.id === 'function' ? uploads.id(uploadId) : null

  // Fallback: manual search by _id / uploadId / phone / imageUrl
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

  if (!upload) {
    return res.status(404).json({ error: 'Farmer upload not found' })
  }

  // Mark this upload as approved
  upload.approved = true

  // Ensure the product main images include this photo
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
