// pages/api/products/index.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'

export default async function handler(req, res) {
  await dbConnect()

  const { method, body, query } = req

  switch (method) {
    case 'GET': {
      try {
        // Public default: only catalog + not sold
        // Admin can override with ?all=true (returns everything)
        // Or use ?includeSold=true to keep catalog filter but include sold
        if (query.all === 'true') {
          const all = await Product.find({}).sort({ createdAt: -1 }).lean()
          return res.status(200).json(mapProducts(all))
        }

        const filter = { source: 'catalog' }
        if (query.includeSold === 'true') {
          // keep catalog-only, but include sold ones
        } else {
          filter.sold = { $ne: true }
        }

        const raw = await Product.find(filter).sort({ createdAt: -1 }).lean()
        return res.status(200).json(mapProducts(raw))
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
          source = 'catalog', // default to catalog unless explicitly "auction"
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
            error: 'Missing or invalid required fields (name, price, quantity, gender, ageRange)',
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
          source: source === 'auction' ? 'auction' : 'catalog',
        })

        return res.status(201).json(mapProducts([product])[0])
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

// helper: normalize product docs
function mapProducts(docs) {
  return docs.map(p => ({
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
}
