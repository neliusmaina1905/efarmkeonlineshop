// pages/api/products/index.js
import dbConnect from '../../../lib/mongodb'
import Product from '../../../models/Product'

export default async function handler(req, res) {
  await dbConnect()

  const { method, body, query } = req

  switch (method) {
    case 'GET':
      return handleGET(req, res, query)

    case 'POST':
      return handlePOST(req, res, body)

    default: {
      res.setHeader('Allow', ['GET', 'POST'])
      return res.status(405).json({ error: `Method ${method} Not Allowed` })
    }
  }
}

async function handleGET(req, res, query) {
  try {
    // ---- caching (tune as needed) ----
    // Public catalog can be cached briefly; admin views should not be cached.
    const isAdminMode = query.all === 'true'
    if (!isAdminMode) {
      // Cache in CDN for 10s, allow stale while revalidating
      res.setHeader('Cache-Control', 'public, s-maxage=10, stale-while-revalidate=30')
    } else {
      res.setHeader('Cache-Control', 'no-store')
    }

    // ---- pagination ----
    const page = Math.max(1, Number(query.page || 1))
    const limit = Math.min(50, Math.max(10, Number(query.limit || 20)))
    const skip = (page - 1) * limit

    // ---- filters ----
    // Default: public catalog + not sold
    // Admin: all=true returns everything
    // includeSold=true: keep catalog filter but include sold
    const filter = {}

    if (query.all === 'true') {
      // no filter
    } else {
      // catalog only unless explicitly asked for another source
      const src = typeof query.source === 'string' ? query.source : 'catalog'
      filter.source = src

      if (query.includeSold === 'true') {
        // include sold (no-op)
      } else {
        filter.sold = { $ne: true }
      }
    }

    // optional search by name (safe + indexed if you add index)
    if (typeof query.search === 'string' && query.search.trim()) {
      filter.name = { $regex: escapeRegex(query.search.trim()), $options: 'i' }
    }

    // ---- projection: send only what UI needs ----
    // Keep images/video because admin page uses images[0].
    // If you want lighter payloads later, you can make it optional (?fields=lite).
    const projection =
      '_id name description price quantity gender ageRange images video createdAt reservedUntil sold source'

    // ---- query in parallel (items + total) ----
    const [items, total] = await Promise.all([
      Product.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select(projection)
        .lean(),
      Product.countDocuments(filter)
    ])

    return res.status(200).json({
      items: mapProducts(items),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    })
  } catch (e) {
    console.error('GET /api/products error:', e)
    return res.status(500).json({ error: 'Server error' })
  }
}

async function handlePOST(req, res, body) {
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
      source = 'catalog' // default catalog unless explicitly "auction"
    } = body || {}

    // Accept numeric strings safely
    const priceNum = toNumber(price)
    const qtyNum = toNumber(quantity)

    // Validate required fields
    if (
      !name ||
      !Number.isFinite(priceNum) ||
      !Number.isFinite(qtyNum) ||
      qtyNum < 0 ||
      !gender ||
      !ageRange
    ) {
      return res.status(400).json({
        error:
          'Missing or invalid required fields (name, price, quantity, gender, ageRange)'
      })
    }

    const product = await Product.create({
      name,
      description,
      price: priceNum,
      quantity: qtyNum,
      gender,
      ageRange,
      images: Array.isArray(images) ? images : [],
      video: video || null,
      source: source === 'auction' ? 'auction' : 'catalog'
    })

    return res.status(201).json(mapProducts([product.toObject ? product.toObject() : product])[0])
  } catch (err) {
    console.error('POST /api/products error:', err)
    return res.status(400).json({ error: err.message || 'Bad request' })
  }
}

// helper: normalize product docs
function mapProducts(docs) {
  return (docs || []).map((p) => ({
    _id: String(p._id),
    name: p.name,
    description: p.description || '',
    price: typeof p.price === 'number' ? p.price : toNumber(p.price) || 0,
    quantity: typeof p.quantity === 'number' ? p.quantity : toNumber(p.quantity) || 0,
    gender: p.gender || null,
    ageRange: p.ageRange || null,
    images: Array.isArray(p.images) ? p.images : [],
    video: p.video || null,
    createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : null,
    reservedUntil: p.reservedUntil ? new Date(p.reservedUntil).toISOString() : null,
    sold: Boolean(p.sold),
    source: p.source || 'catalog'
  }))
}

function toNumber(v) {
  if (typeof v === 'number') return v
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    return Number.isFinite(n) ? n : NaN
  }
  return NaN
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
