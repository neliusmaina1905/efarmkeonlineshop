// pages/api/products/index.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'

export default async function handler(req, res) {
  await dbConnect()

  const { method, body, query } = req

  switch (method) {
    case 'GET': {
      try {
        // Public list: only catalog items unless ?all=true is passed
        const filter = query.all === 'true' ? {} : { source: 'catalog' }

        const raw = await Product.find(filter)
          .sort({ createdAt: -1 })
          .lean()

        const products = raw.map(p => ({
          _id:           p._id.toString(),
          name:          p.name,
          description:   p.description || '',
          price:         p.price,
          quantity:      p.quantity ?? 0,
          gender:        p.gender || null,
          ageRange:      p.ageRange || null,
          images:        p.images || [],
          video:         p.video || null,
          createdAt:     p.createdAt?.toISOString?.() || null,
          reservedUntil: p.reservedUntil?.toISOString?.() || null,
          sold:          Boolean(p.sold),
          source:        p.source || 'catalog',
        }))

        return res.status(200).json(products)
      } catch (e) {
        console.error('GET /api/products error:', e)
        return res.status(500).json({ error: 'Server error' })
      }
    }

    case 'POST': {
      try {
        const {
          name,
          description = '',
          price,
          quantity = 1,
          gender,
          ageRange,
          images = [],
          video = null,
          // allow explicit source override if you ever need it, otherwise default to 'catalog'
          source = 'catalog',
        } = body || {}

        // Validate required fields
        if (
          !name ||
          typeof price !== 'number' ||
          typeof quantity !== 'number' ||
          quantity < 0 ||
          !gender ||
          !ageRange
        ) {
          return res.status(400).json({
            error:
              'Missing or invalid required fields (name, price, quantity, gender, ageRange)',
          })
        }

        const product = await Product.create({
          name,
          description,
          price,
          quantity,
          gender,
          ageRange,
          images,
          video,
          // ⬇️ ensure public uploads land in the catalog by default
          source: source === 'auction' ? 'auction' : 'catalog',
        })

        return res.status(201).json({
          _id:           product._id.toString(),
          name:          product.name,
          description:   product.description || '',
          price:         product.price,
          quantity:      product.quantity,
          gender:        product.gender || null,
          ageRange:      product.ageRange || null,
          images:        product.images || [],
          video:         product.video || null,
          createdAt:     product.createdAt?.toISOString?.() || null,
          reservedUntil: product.reservedUntil?.toISOString?.() || null,
          sold:          Boolean(product.sold),
          source:        product.source || 'catalog',
        })
      } catch (err) {
        console.error('POST /api/products error:', err)
        return res.status(400).json({ error: err.message || 'Bad request' })
      }
    }

    default: {
      res.setHeader('Allow', ['GET', 'POST'])
      return res.status(405).json({ error: `Method ${method} Not Allowed` })
    }
  }
}
