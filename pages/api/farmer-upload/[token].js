// pages/api/farmer-upload/[token].js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'

function normalizePhone(p = '') {
  return p.replace(/\D+/g, '')
}

export default async function handler(req, res) {
  const { token } = req.query

  if (!token || typeof token !== 'string') {
    return res.status(400).json({ error: 'Missing upload token.' })
  }

  await dbConnect()

  const auction = await Auction.findOne(
    { 'farmerUploadLinks.token': token },
    { title: 1, location: 1, farmerUploadLinks: 1 }
  )

  if (!auction) {
    return res
      .status(404)
      .json({ error: 'Upload link not found for any auction.' })
  }

  const link = (auction.farmerUploadLinks || []).find(
    (l) => l.token === token
  )

  if (!link) {
    return res
      .status(404)
      .json({ error: 'Upload link not found for any auction.' })
  }

  const now = new Date()
  if (link.expiresAt && link.expiresAt < now) {
    return res.status(410).json({ error: 'This upload link has expired.' })
  }
  if (link.status === 'revoked') {
    return res
      .status(410)
      .json({ error: 'This upload link is no longer active.' })
  }

  // ---------- GET ----------
  if (req.method === 'GET') {
    return res.status(200).json({
      auctionId: auction._id.toString(),
      auctionTitle: auction.title,
      auctionLocation: auction.location,
      expiresAt: link.expiresAt,
      status: link.status,
    })
  }

  // ---------- POST ----------
  if (req.method === 'POST') {
    const { mode, phone, imageUrl } = req.body || {}

    const normalized = normalizePhone(phone || '')
    const linkPhone = normalizePhone(link.phone || '')

    if (!normalized) {
      return res.status(400).json({ error: 'Phone number is required.' })
    }
    if (normalized !== linkPhone) {
      return res.status(401).json({
        error: 'Phone not recognized for this upload link.',
      })
    }

    // verify only
    if (mode === 'verify') {
      return res.status(200).json({
        ok: true,
        message: 'Phone verified.',
      })
    }

    // create photo-only lot
    if (mode === 'createLot') {
      if (!imageUrl || typeof imageUrl !== 'string') {
        return res
          .status(400)
          .json({ error: 'Image URL is required.' })
      }

      const product = await Product.create({
        name: 'Auction Goat Photo',
        description: '',
        price: 0,          // photo only – not a sale lot
        quantity: 0,       // does NOT affect goat totals
        images: [imageUrl],
        source: 'auction',
        auction: auction._id,
        approved: false,   // admin can review/approve later
        farmer: {
          phone: link.phone,
        },
        photoOnly: true,   // <-- key flag
      })

      // NOTE: we DO NOT push this into auction.items.
      // That keeps sale lots and goat counts under admin control.

      return res.status(201).json({
        ok: true,
        productId: product._id.toString(),
      })
    }

    return res.status(400).json({ error: 'Invalid mode.' })
  }

  res.setHeader('Allow', ['GET', 'POST'])
  return res
    .status(405)
    .json({ error: `Method ${req.method} Not Allowed` })
}
