// pages/api/products/index.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'

export default async function handler(req, res) {
  const { method, body } = req
  await dbConnect()

  switch (method) {
    case 'GET': {
      // Fetch all products, most recent first
      const raw = await Product.find({}).sort({ createdAt: -1 }).lean()
      const products = raw.map(p => ({
        _id:           p._id.toString(),
        name:          p.name,
        description:   p.description,
        price:         p.price,
        quantity:      p.quantity ?? 0,
        gender:        p.gender || null,
        ageRange:      p.ageRange || null,
        images:        p.images || [],
        video:         p.video || null,
        createdAt:     p.createdAt.toISOString(),
        reservedUntil: p.reservedUntil?.toISOString() || null,
        sold:          Boolean(p.sold),
      }))
      return res.status(200).json(products)
    }

    case 'POST': {
      try {
        const {
          name,
          description = '',
          price,
          quantity = 1,      // default to 1 instead of 0
          gender,
          ageRange,
          images = [],
          video = null
        } = body

        // Validate required fields
        if (
          !name ||
          typeof price !== 'number' ||
          typeof quantity !== 'number' ||
          quantity < 0 ||
          !gender ||
          !ageRange
        ) {
          return res
            .status(400)
            .json({ error: 'Missing or invalid required fields (name, price, quantity, gender, ageRange)' })
        }

        // Create the product
        const product = await Product.create({
          name,
          description,
          price,
          quantity,
          gender,
          ageRange,
          images,
          video
        })

        // Return the created product
        return res.status(201).json({
          _id:           product._id.toString(),
          name:          product.name,
          description:   product.description,
          price:         product.price,
          quantity:      product.quantity,
          gender:        product.gender,
          ageRange:      product.ageRange,
          images:        product.images,
          video:         product.video,
          createdAt:     product.createdAt.toISOString(),
          reservedUntil: product.reservedUntil,
          sold:          product.sold
        })
      } catch (err) {
        console.error('Error creating product:', err)
        return res.status(400).json({ error: err.message })
      }
    }

    default:
      res.setHeader('Allow', ['GET', 'POST'])
      return res.status(405).end(`Method ${method} Not Allowed`)
  }
}
