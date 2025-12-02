// pages/api/admin/approve-farmer-photo.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'
// import your auth util here (NextAuth, custom middleware, etc.)

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  // TODO: add proper admin auth check
  // const session = await getSession({ req })
  // if (!session || session.user.role !== 'admin') { ... }

  const { productId, uploadId } = req.body || {}
  if (!productId || !uploadId) {
    return res
      .status(400)
      .json({ error: 'productId and uploadId are required.' })
  }

  await dbConnect()

  const product = await Product.findById(productId)
  if (!product) {
    return res.status(404).json({ error: 'Product not found.' })
  }

  const upload = product.farmerUploads.id(uploadId)
  if (!upload) {
    return res.status(404).json({ error: 'Upload not found.' })
  }

  // Add to main gallery if not already there
  product.images = product.images || []
  if (!product.images.includes(upload.imageUrl)) {
    product.images.push(upload.imageUrl)
  }

  upload.approved = true
  await product.save()

  return res.status(200).json({ ok: true })
}
