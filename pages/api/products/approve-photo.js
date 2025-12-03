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

  const { uploadId } = req.body || {}

  if (!uploadId) {
    return res.status(400).json({ error: 'uploadId is required.' })
  }

  if (!mongoose.isValidObjectId(uploadId)) {
    return res.status(400).json({ error: 'Invalid upload id' })
  }

  await dbConnect()

  // Find the product that owns this farmer upload
  const product = await Product.findOne({
    'farmerUploads._id': uploadId,
  })

  if (!product) {
    return res
      .status(404)
      .json({ error: 'Product not found for this upload' })
  }

  // Get the subdocument by its _id
  const upload = product.farmerUploads.id(uploadId)
  if (!upload) {
    return res.status(404).json({ error: 'Farmer upload not found' })
  }

  // Mark this upload as approved
  upload.approved = true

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
    uploadId: upload._id.toString(),
    imageUrl: upload.imageUrl || null,
  })
}
