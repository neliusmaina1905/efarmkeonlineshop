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

  // Basic id sanity check
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid product id' })
  }

  // Require a logged-in user (you’re already on /admin in the UI)
  const session = await getServerSession(req, res, authOptions)
  if (!session) {
    return res.status(401).json({ error: 'Not authenticated' })
  }

  await dbConnect()

  // Set approved = true
  const product = await Product.findByIdAndUpdate(
    id,
    { $set: { approved: true } },
    { new: true }
  )

  if (!product) {
    return res.status(404).json({ error: 'Product not found' })
  }

  return res.status(200).json({
    ok: true,
    _id: product._id.toString(),
    approved: product.approved,
  })
}
