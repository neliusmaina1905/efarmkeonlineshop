// pages/api/auctions/[id]/items.js
import dbConnect from '../../../../lib/mongodb'
import Auction from '../../../../models/Auction'
import Product from '../../../../models/Product'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  const { id } = req.query

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid auction id' })
  }

  await dbConnect()

  if (req.method === 'POST') {
    try {
      const {
        name, price, quantity, gender, ageRange,
        description = '',
        images = [], // array of URLs
        video    = undefined
      } = req.body || {}

      // Basic validation for “independent” goat creation
      if (!name || typeof name !== 'string') {
        return res.status(400).json({ error: 'name is required' })
      }
      if (price == null || isNaN(Number(price))) {
        return res.status(400).json({ error: 'price is required (number)' })
      }
      if (quantity == null || isNaN(Number(quantity))) {
        return res.status(400).json({ error: 'quantity is required (number)' })
      }
      if (!gender || !['Buck','Doe'].includes(gender)) {
        return res.status(400).json({ error: 'gender must be Buck or Doe' })
      }
      if (!ageRange || typeof ageRange !== 'string') {
        return res.status(400).json({ error: 'ageRange is required' })
      }

      const auction = await Auction.findById(id)
      if (!auction) return res.status(404).json({ error: 'Auction not found' })

      // Create the goat (Product) first — independent of “inventory” list
      const product = await Product.create({
        name,
        description,
        price: Number(price),
        quantity: Number(quantity),
        gender,
        ageRange,
        images,
        ...(video ? { video } : {})
      })

      // Attach it to this auction (avoid duplicates)
      await Auction.updateOne(
        { _id: id },
        { $addToSet: { items: product._id } }
      )

      // Minimal payload back for instant UI update
      return res.status(201).json({
        ok: true,
        auctionId: id,
        product: {
          _id:      product._id.toString(),
          name:     product.name,
          price:    product.price,
          quantity: product.quantity,
          gender:   product.gender,
          ageRange: product.ageRange,
          images:   product.images || [],
          ...(product.video ? { video: product.video } : {})
        }
      })
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: 'Server error' })
    }
  }

  // (Optional) remove a goat from an auction without deleting the product
  if (req.method === 'DELETE') {
    try {
      const { productId } = req.body || {}
      if (!productId || !mongoose.isValidObjectId(productId)) {
        return res.status(400).json({ error: 'Missing or invalid productId' })
      }
      const auction = await Auction.findById(id)
      if (!auction) return res.status(404).json({ error: 'Auction not found' })

      await Auction.updateOne(
        { _id: id },
        { $pull: { items: new mongoose.Types.ObjectId(productId) } }
      )
      return res.status(200).json({ ok: true })
    } catch (err) {
      console.error(err)
      return res.status(500).json({ error: 'Server error' })
    }
  }

  res.setHeader('Allow', ['POST', 'DELETE'])
  return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
}
