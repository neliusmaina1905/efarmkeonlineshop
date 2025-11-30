// pages/api/auctions/create-online-lot.js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import Product from '../../../models/Product'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  const { auctionId, price } = req.body || {}

  if (!auctionId || !mongoose.isValidObjectId(auctionId)) {
    return res.status(400).json({ error: 'Valid auctionId is required' })
  }

  await dbConnect()

  const auction = await Auction.findById(auctionId)
  if (!auction) {
    return res.status(404).json({ error: 'Auction not found' })
  }

  const total = Number(auction.totalGoatsSupplied || 0)
  if (!Number.isFinite(total) || total <= 0) {
    return res
      .status(400)
      .json({ error: 'Auction has no totalGoatsSupplied to allocate' })
  }

  // If items already exist, do not duplicate
  if (Array.isArray(auction.items) && auction.items.length > 0) {
    return res.status(400).json({
      error: 'Auction already has online lots (items array is not empty)',
    })
  }

  // Create one product representing all goats in this auction
  const product = new Product({
    name: auction.title || 'Auction Goats',
    description:
      auction.description ||
      `Goats allocated to auction ${auction.title || ''}`,
    price: Number(price ?? 0),          // you can override in the POST body
    quantity: total,                    // 316 in your example
    source: 'auction',
    // if your Product schema has an auctionId field, set it too:
    // auctionId: auction._id,
  })

  await product.save()

  // Attach this product to the auction's items list
  auction.items = [...(auction.items || []), product._id]
  await auction.save()

  return res.status(200).json({
    ok: true,
    auctionId: auction._id.toString(),
    productId: product._id.toString(),
    quantity: product.quantity,
  })
}
