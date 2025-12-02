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

  // Find the auction that owns this token and pull out just that link
  const auction = await Auction.findOne(
    { 'farmerUploadLinks.token': token },
    {
      title: 1,
      location: 1,
      farmerUploadLinks: 1,
      totalGoatsSupplied: 1, // harmless, might be useful later
    }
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

  // Helper to extract farmer-side meta from the link
  const farmerName =
    link.farmerName || link.name || link.contactName || null
  const registeredGoats =
    typeof link.registeredGoats === 'number'
      ? link.registeredGoats
      : typeof link.expectedGoats === 'number'
      ? link.expectedGoats
      : typeof link.totalGoats === 'number'
      ? link.totalGoats
      : null

  // ---------- GET: load info for the public page ----------
  if (req.method === 'GET') {
    return res.status(200).json({
      auctionId: auction._id.toString(),
      auctionTitle: auction.title,
      auctionLocation: auction.location,
      expiresAt: link.expiresAt,
      status: link.status,
      // optional farmer info (read-only, for display)
      farmerName,
      registeredGoats,
    })
  }

  // ---------- POST: verify phone / create lot ----------
  if (req.method === 'POST') {
    const {
      mode,
      phone,
      price,
      gender,
      ageRange,
      description,
      imageUrl,
    } = req.body || {}

    // common phone check
    const normalized = normalizePhone(phone || '')
    const linkPhone = normalizePhone(link.phone || '')

    if (!normalized) {
      return res
        .status(400)
        .json({ error: 'Phone number is required.' })
    }
    if (normalized !== linkPhone) {
      return res.status(401).json({
        error: 'Phone not recognized for this upload link.',
      })
    }

    // --- Mode: verify phone only ---
    if (mode === 'verify') {
      // How many goat lots this farmer has already uploaded (for info only)
      const uploadedGoats = await Product.countDocuments({
        auction: auction._id,
        'farmer.phone': link.phone,
      })

      return res.status(200).json({
        ok: true,
        message: 'Phone verified.',
        farmerName,
        registeredGoats,
        uploadedGoats,
      })
    }

    // --- Mode: create lot ---
    if (mode === 'createLot') {
      const priceNum = Number(price)
      if (!priceNum || priceNum <= 0) {
        return res
          .status(400)
          .json({ error: 'Valid price is required.' })
      }
      if (!gender || !['Buck', 'Doe'].includes(gender)) {
        return res.status(400).json({
          error: 'Gender must be Buck or Doe.',
        })
      }
      if (!ageRange || !String(ageRange).trim()) {
        return res
          .status(400)
          .json({ error: 'Age range is required.' })
      }
      if (!imageUrl || typeof imageUrl !== 'string') {
        return res
          .status(400)
          .json({ error: 'Image URL is required.' })
      }

      // NOTE: We DO NOT modify auction.totalGoatsSupplied here.
      // Goat counts are managed only by sub-admin/admin.

      // Create product lot (unapproved by default)
      const product = await Product.create({
        name: 'Auction Goat',
        description: description || '',
        price: priceNum,
        quantity: 1,
        gender,
        ageRange,
        images: [imageUrl],
        source: 'auction',
        auction: auction._id,
        approved: false, // gate for admin review
        farmer: {
          phone: link.phone,
          name: farmerName || undefined,
        },
      })

      // Attach to auction.items so it shows on the auction detail
      await Auction.updateOne(
        { _id: auction._id },
        { $addToSet: { items: product._id } }
      )

      return res.status(201).json({
        ok: true,
        productId: product._id.toString(),
      })
    }

    // unknown mode
    return res.status(400).json({ error: 'Invalid mode.' })
  }

  // Any other method
  res.setHeader('Allow', ['GET', 'POST'])
  return res
    .status(405)
    .json({ error: `Method ${req.method} Not Allowed` })
}
