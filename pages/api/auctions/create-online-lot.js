// pages/api/auctions/create-online-lot.js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} not allowed` })
  }

  try {
    await dbConnect()

    const { auctionId, price } = req.body || {}

    if (!auctionId || !mongoose.isValidObjectId(auctionId)) {
      return res.status(400).json({ error: 'Valid auctionId is required' })
    }

    const auction = await Auction.findById(auctionId)
    if (!auction) {
      return res.status(404).json({ error: 'Auction not found' })
    }

    const qty = Number(auction.totalGoatsSupplied || 0)
    if (!Number.isFinite(qty) || qty <= 0) {
      return res
        .status(400)
        .json({ error: 'Auction has no goats to allocate (totalGoatsSupplied <= 0)' })
    }

    // Try to use an existing product referenced in auction.items
    const itemIds = (Array.isArray(auction.items) ? auction.items : [])
      .filter((id) => mongoose.isValidObjectId(id))

    let product
    if (itemIds.length > 0) {
      const existingProducts = await Product.find({ _id: { $in: itemIds } })

      if (existingProducts.length > 0) {
        // ✅ Update first existing lot
        product = existingProducts[0]
        product.quantity = qty
        if (price !== undefined) {
          product.price = Number(price)
        }
        product.sold = false
        product.source = 'auction'
        if (!product.name) {
          product.name = auction.title || 'Auction lot'
        }

        await product.save()

        // Ensure auction.items only contains this lot
        auction.items = [product._id]
        await auction.save()

        return res.status(200).json({
          ok: true,
          mode: 'updated',
          auctionId: auction._id.toString(),
          productId: product._id.toString(),
          quantity: product.quantity,
          price: product.price,
        })
      }
      // If IDs exist but no products found, we fall through and create a fresh lot
    }

    // ❇️ No valid existing lot – create a new one
    product = await Product.create({
      name: auction.title || 'Auction lot',
      description: `Online lot for ${auction.title || 'auction'} at ${
        auction.location || ''
      }`,
      price: Number(price || 0),
      quantity: qty,
      images: auction.bannerImage ? [auction.bannerImage] : [],
      source: 'auction',
      sold: false,
    })

    auction.items = [product._id]
    await auction.save()

    return res.status(200).json({
      ok: true,
      mode: 'created',
      auctionId: auction._id.toString(),
      productId: product._id.toString(),
      quantity: product.quantity,
      price: product.price,
    })
  } catch (err) {
    console.error('create-online-lot error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
