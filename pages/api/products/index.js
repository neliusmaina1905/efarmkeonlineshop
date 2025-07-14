// pages/api/products/index.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'

export default async function handler(req, res) {
  const { method, body } = req
  await dbConnect()

  switch (method) {
    case 'GET': {
      // Fetch all products (including reservedUntil & sold)
      const raw = await Product.find({}).sort({ createdAt: -1 }).lean()
      const products = raw.map(p => ({
        _id:           p._id.toString(),
        name:          p.name,
        description:   p.description,
        price:         p.price,
        images:        p.images || [],
        video:         p.video || null,
        createdAt:     p.createdAt.toISOString(),
        reservedUntil: p.reservedUntil?.toISOString() || null,
        sold:          p.sold || false,
      }))
      return res.status(200).json(products)
    }

    case 'POST':
      try {
        const { name, description, price, images, video } = body
        const product = await Product.create({ name, description, price, images, video })
        // respond with the newly created product
        return res.status(201).json({
          _id:           product._id.toString(),
          name:          product.name,
          description:   product.description,
          price:         product.price,
          images:        product.images,
          video:         product.video,
          createdAt:     product.createdAt.toISOString(),
          reservedUntil: product.reservedUntil,
          sold:          product.sold
        })
      } catch (err) {
        return res.status(400).json({ error: err.message })
      }

    default:
      res.setHeader('Allow', ['GET', 'POST'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
