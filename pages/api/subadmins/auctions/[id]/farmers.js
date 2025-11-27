// pages/api/subadmins/auctions/[id]/farmers.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import Product from '../../../../../models/Product'

// 🔐 bring in NextAuth session + options
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../../auth/[...nextauth]'

export default async function handler(req, res) {
  // Only allow POST from the sub-admin form
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    // 🔐 1) check session
    const session = await getServerSession(req, res, authOptions)

    if (!session) {
      return res.status(401).json({ error: 'Not authenticated' })
    }

    const role = session.user?.role || 'user'
    if (role !== 'subadmin' && role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' })
    }

    // 2) normal logic
    await dbConnect()

    const { id } = req.query
    const {
      farmerName,
      farmerPhone,
      constituency,
      ward,
      goatsSupplied,
    } = req.body

    // Basic validation
    if (!farmerName || !farmerPhone || goatsSupplied == null) {
      return res.status(400).json({ error: 'Missing required fields' })
    }

    const goats = Number(goatsSupplied)
    if (Number.isNaN(goats) || goats < 1) {
      return res
        .status(400)
        .json({ error: 'goatsSupplied must be a positive number' })
    }

    // Find the auction
    const auction = await Auction.findById(id)
    if (!auction) {
      return res.status(404).json({ error: 'Auction not found' })
    }

    // Push farmer into embedded array (matches FarmerSubSchema)
    auction.farmers.push({
      name: farmerName,
      phone: farmerPhone,
      constituency: constituency || '',
      ward: ward || '',
      goatsSupplied: goats,
      // createdAt will default in schema
    })

    // Increment running total
    auction.totalGoatsSupplied =
      (auction.totalGoatsSupplied || 0) + goats

    // ---- AUTO-CREATE / UPDATE THE ONLINE LOT PRODUCT ----
    let lot = await Product.findOne({ auction: auction._id })

    if (!lot) {
      lot = await Product.create({
        name: auction.title || 'Auction Goats',
        description: `Online sale lot for ${auction.title || 'this auction'}.`,
        price: 0, // admin will edit price in normal product admin screen
        quantity: auction.totalGoatsSupplied,
        images: [],
        source: 'auction',
        auction: auction._id,
      })
    } else {
      lot.quantity = auction.totalGoatsSupplied
      await lot.save()
    }

    const lotIdStr = lot._id.toString()
    if (!auction.items.some((i) => i.toString() === lotIdStr)) {
      auction.items.push(lot._id)
    }

    await auction.save()

    // Always return JSON so the client can call res.json() safely
    return res.status(201).json({
      ok: true,
      totalGoatsSupplied: auction.totalGoatsSupplied,
      farmersCount: auction.farmers.length,
      lotId: lot._id.toString(),
    })
  } catch (err) {
    console.error('Error saving farmer entry', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
