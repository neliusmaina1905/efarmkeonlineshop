// pages/api/admin/products/[id]/approve.js
import dbConnect from '../../../../../lib/mongodb'
import Product from '../../../../../models/Product'
import mongoose from 'mongoose'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../../auth/[...nextauth]'

export default async function handler(req, res) {
  const { id } = req.query

  if (!['POST', 'PATCH'].includes(req.method)) {
    res.setHeader('Allow', ['POST', 'PATCH'])
    return res
      .status(405)
      .json({ error: `Method ${req.method} Not Allowed` })
  }

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid product id' })
  }

  const session = await getServerSession(req, res, authOptions)
  const role = session?.user?.role || 'guest'
  // keep approval strictly admin if you prefer:
  if (role !== 'admin') {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  await dbConnect()

  const product = await Product.findByIdAndUpdate(
    id,
    { approved: true },
    { new: true }
  )

  if (!product) {
    return res.status(404).json({ error: 'Product not found' })
  }

  return res.status(200).json({
    ok: true,
    productId: product._id.toString(),
    approved: product.approved,
  })
}
