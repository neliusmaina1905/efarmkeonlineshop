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
    return res.status(400).json({ error: 'Missing token' })
  }

  await dbConnect()

  // Find auction + the specific upload link
  const auction = await Auction.findOne({
    'farmerUploadLinks.token': token,
  })

  if (!auction) {
    return res
      .status(404)
      .json({ error: 'Upload link not found for any auction.' })
  }

  const link = auction.farmerUploadLinks.find(l => l.token === token)
  if (!link) {
    return res
      .status(404)
      .json({ error: 'Upload link not found for this auction.' })
  }

  const now = new Date()
  const isExpired =
    (link.expiresAt && link.expiresAt < now) ||
    link.status === 'revoked'

  // ---------- GET: return auction + link info ----------
  if (req.method === 'GET') {
    return res.status(200).json({
      auctionId: auction._id.toString(),
      auctionTitle: auction.title || '',
      auctionLocation: auction.location || '',
      expiresAt: link.expiresAt || null,
      // front-end treats anything != 'pending' as expired,
      // so keep 'pending' unless truly revoked/expired:
      status: isExpired ? 'expired' : link.status || 'pending',
    })
  }

  // ---------- POST: verify phone / create lot ----------
  if (req.method === 'POST') {
    if (isExpired) {
      return res
        .status(400)
        .json({ error: 'This upload link is no longer active.' })
    }

    let body
    try {
      body = req.body || {}
    } catch {
      body = {}
    }

    const { mode } = body

    // --- 1) Verify phone ----------------------------------------------------
    if (mode === 'verify') {
      const clean = normalizePhone(body.phone || '')
      if (!clean) {
        return res
          .status(400)
          .json({ error: 'Phone number is required.' })
      }

      if (clean !== normalizePhone(link.phone)) {
        return res.status(400).json({
          error:
            'Phone not recognized for this link. Please contact the auction organizer.',
        })
      }

      // OK
      return res.status(200).json({
        ok: true,
        phone: clean,
        auctionId: auction._id.toString(),
      })
    }

    // --- 2) Create lot (single goat) ----------------------------------------
    if (mode === 'createLot') {
      const phoneClean = normalizePhone(body.phone || '')
      const { price, gender, ageRange, description, imageUrl } = body

      if (!phoneClean) {
        return res
          .status(400)
          .json({ error: 'Phone number is required.' })
      }
      if (phoneClean !== normalizePhone(link.phone)) {
        return res.status(400).json({
          error:
            'Phone not recognized for this link. Please contact the auction organizer.',
        })
      }

      const priceNum = Number(price)
      if (!priceNum || priceNum <= 0) {
        return res
          .status(400)
          .json({ error: 'Price must be a positive number.' })
      }

      if (!gender || !['Buck', 'Doe'].includes(gender)) {
        return res
          .status(400)
          .json({ error: 'Gender must be Buck or Doe.' })
      }

      if (!ageRange || typeof ageRange !== 'string') {
        return res
          .status(400)
          .json({ error: 'Age range is required.' })
      }

      if (!imageUrl || typeof imageUrl !== 'string') {
        return res
          .status(400)
          .json({ error: 'Image URL is required.' })
      }

      // Create the Product as an auction lot, with approval gate
      const product = await Product.create({
        name:
          (auction.title ? `${auction.title} goat` : 'Auction goat'),
        description: description || '',
        price: priceNum,
        quantity: 1,
        images: [imageUrl],
        gender,
        ageRange,
        source: 'auction',
        approved: false, // admin must approve before visible in marketplace
        farmer: {
          name: '',
          phone: phoneClean,
          constituency: '',
          ward: '',
          goatsSupplied: 1,
        },
      })

      // Attach to this auction
      auction.items.push(product._id)
      auction.totalGoatsSupplied =
        (auction.totalGoatsSupplied || 0) + 1

      // If you want single-use links, uncomment below:
      // link.status = 'used'

      await auction.save()

      return res.status(201).json({
        ok: true,
        auctionId: auction._id.toString(),
        productId: product._id.toString(),
        approved: false,
      })
    }

    return res
      .status(400)
      .json({ error: 'Invalid mode. Use "verify" or "createLot".' })
  }

  // ---------- Method not allowed ----------
  res.setHeader('Allow', ['GET', 'POST'])
  return res
    .status(405)
    .json({ error: `Method ${req.method} Not Allowed` })
}
