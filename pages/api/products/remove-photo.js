// pages/api/products/remove-photo.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
import mongoose from 'mongoose'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../auth/[...nextauth]'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res
      .status(405)
      .json({ error: `Method ${req.method} Not Allowed` })
  }

  const session = await getServerSession(req, res, authOptions)
  if (!session) {
    return res.status(401).json({ error: 'Not authenticated' })
  }

  const { productId, uploadId } = req.body || {}

  if (!productId || !uploadId) {
    return res.status(400).json({
      error: 'productId and uploadId are required.',
    })
  }

  if (!mongoose.isValidObjectId(productId)) {
    return res.status(400).json({ error: 'Invalid product id' })
  }

  await dbConnect()

  const product = await Product.findById(productId)
  if (!product) {
    return res
      .status(404)
      .json({ error: 'Product not found.' })
  }

  const uploads = Array.isArray(product.farmerUploads)
    ? product.farmerUploads
    : []

  let upload =
    typeof uploads.id === 'function' ? uploads.id(uploadId) : null

  if (!upload) {
    upload = uploads.find((u) => {
      if (!u) return false
      return (
        (u._id && String(u._id) === String(uploadId)) ||
        (u.uploadId && String(u.uploadId) === String(uploadId))
      )
    })
  }

  if (!upload) {
    return res.status(404).json({
      error: 'Upload not found on this product.',
    })
  }

  // soft delete
  upload.removed = true
  upload.approved = false

  // remove from product.images if no other active upload uses it
  if (upload.imageUrl) {
    const url = upload.imageUrl
    const stillUsed = uploads.some(
      (u) =>
        u &&
        u !== upload &&
        u.imageUrl === url &&
        u.approved === true &&
        u.removed !== true
    )

    if (!stillUsed && Array.isArray(product.images)) {
      product.images = product.images.filter((img) => img !== url)
    }
  }

  product.markModified('farmerUploads')
  await product.save()

  return res.status(200).json({ ok: true })
}
