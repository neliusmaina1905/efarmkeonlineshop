// pages/api/farmer-upload/[token].js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

function normalizePhone(p = '') {
  return p.replace(/\D+/g, '')
}

export default async function handler(req, res) {
  const { token } = req.query

  if (!token || typeof token !== 'string') {
    return res.status(400).json({ error: 'Missing upload token.' })
  }

  await dbConnect()

  // Find the auction that owns this token
  const auction = await Auction.findOne(
    { 'farmerUploadLinks.token': token },
    {
      title: 1,
      location: 1,
      farmerUploadLinks: 1,
      items: 1,
      description: 1,
      totalGoatsSupplied: 1,
      basePrice: 1,
      onlinePrice: 1,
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

  // ---------- GET: load info ----------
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
      return res.status(200).json({
        ok: true,
        message: 'Phone verified.',
        farmerName: link.farmerName || '',
        registeredGoats: link.registeredGoats || null,
        uploadedGoats: link.uploadedGoats || null,
      })
    }

    // --- Mode: createPhoto (store as pending for admin review) ---
    if (mode === 'createPhoto') {
      if (!imageUrl || typeof imageUrl !== 'string') {
        return res
          .status(400)
          .json({ error: 'Image URL is required.' })
      }

      // 1) Find / create the main auction product (online lot)
      let mainProduct = null

      // Prefer a product already linked via auction.items
      if (Array.isArray(auction.items) && auction.items.length > 0) {
        mainProduct = await Product.findOne({
          _id: { $in: auction.items },
          auction: auction._id,
          source: 'auction',
        }).sort({ quantity: -1 }) // the one with biggest stock
      }

      // Fallback: find by auction reference alone
      if (!mainProduct) {
        mainProduct = await Product.findOne({
          auction: auction._id,
          source: 'auction',
        }).sort({ quantity: -1 })
      }

      // If still none, create a single online-lot product now
      if (!mainProduct) {
        mainProduct = await Product.create({
          name: auction.title || 'Auction Lot',
          description: auction.description || '',
          price: auction.basePrice || auction.onlinePrice || 0,
          quantity: Number(auction.totalGoatsSupplied || 0),
          images: [],
          source: 'auction',
          auction: auction._id,
          approved: true,
        })

        await Auction.updateOne(
          { _id: auction._id },
          { $addToSet: { items: mainProduct._id } }
        )
      }

      // 2) Store as a *pending* farmer upload (DO NOT add to images[])
      mainProduct.farmerUploads = mainProduct.farmerUploads || []
      mainProduct.farmerUploads.push({
        imageUrl,
        phone: normalized,
        uploadedAt: new Date(),
        approved: false,
        removed: false, // <-- new flag
      })

      await mainProduct.save()

      const lastUpload =
        mainProduct.farmerUploads[mainProduct.farmerUploads.length - 1]

      return res.status(201).json({
        ok: true,
        productId: mainProduct._id.toString(),
        uploadId: lastUpload?._id?.toString() || null,
      })
    }

    return res.status(400).json({ error: 'Invalid mode.' })
  }

  res.setHeader('Allow', ['GET', 'POST'])
  return res
    .status(405)
    .json({ error: `Method ${req.method} Not Allowed` })
}
