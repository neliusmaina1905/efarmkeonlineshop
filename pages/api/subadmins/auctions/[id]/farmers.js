// pages/api/subadmins/auctions/[id]/farmers.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import Product from '../../../../../models/Product'

import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../../auth/[...nextauth]'

export default async function handler(req, res) {
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    // 🔐 Auth guard
    const session = await getServerSession(req, res, authOptions)

    if (!session) {
      return res.status(401).json({ error: 'Not authenticated' })
    }

    const role = session.user?.role || 'user'
    if (role !== 'subadmin' && role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' })
    }

    await dbConnect()

    const { id } = req.query
    const auction = await Auction.findById(id)

    if (!auction) {
      return res.status(404).json({ error: 'Auction not found' })
    }

    // ---------- GET: list farmers ----------
    if (req.method === 'GET') {
      return res.status(200).json({
        ok: true,
        totalGoatsSupplied: auction.totalGoatsSupplied || 0,
        farmers: auction.farmers.map((f, index) => ({
          index,
          name: f.name,
          phone: f.phone,
          constituency: f.constituency,
          ward: f.ward,
          goatsSupplied: f.goatsSupplied,
          createdAt: f.createdAt,
        })),
      })
    }

    // ---------- POST: add farmer ----------
    if (req.method === 'POST') {
      const {
        farmerName,
        farmerPhone,
        constituency,
        ward,
        goatsSupplied,
      } = req.body

      if (!farmerName || !farmerPhone || goatsSupplied == null) {
        return res.status(400).json({ error: 'Missing required fields' })
      }

      const goats = Number(goatsSupplied)
      if (Number.isNaN(goats) || goats < 1) {
        return res
          .status(400)
          .json({ error: 'goatsSupplied must be a positive number' })
      }

      auction.farmers.push({
        name: farmerName,
        phone: farmerPhone,
        constituency: constituency || '',
        ward: ward || '',
        goatsSupplied: goats,
      })

      auction.totalGoatsSupplied =
        (auction.totalGoatsSupplied || 0) + goats

      // Upsert auction lot product
      let lot = await Product.findOne({ auction: auction._id })

      if (!lot) {
        lot = await Product.create({
          name: auction.title || 'Auction Goats',
          description: `Online sale lot for ${auction.title || 'this auction'}.`,
          price: 0,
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

      return res.status(201).json({
        ok: true,
        totalGoatsSupplied: auction.totalGoatsSupplied,
        farmersCount: auction.farmers.length,
        lotId: lot._id.toString(),
      })
    }

    // ---------- DELETE: remove a farmer by index ----------
    if (req.method === 'DELETE') {
      const { index } = req.body
      const idx = Number(index)

      if (!Number.isInteger(idx)) {
        return res.status(400).json({ error: 'Invalid index' })
      }
      if (idx < 0 || idx >= auction.farmers.length) {
        return res.status(404).json({ error: 'Farmer entry not found' })
      }

      const farmer = auction.farmers[idx]
      const goats = Number(farmer.goatsSupplied) || 0

      // Adjust total goats
      auction.totalGoatsSupplied = Math.max(
        0,
        (auction.totalGoatsSupplied || 0) - goats
      )

      // Remove the farmer entry
      auction.farmers.splice(idx, 1)

      // Update lot product quantity (if it exists)
      const lot = await Product.findOne({ auction: auction._id })
      if (lot) {
        lot.quantity = auction.totalGoatsSupplied
        await lot.save()
      }

      await auction.save()

      return res.status(200).json({
        ok: true,
        totalGoatsSupplied: auction.totalGoatsSupplied,
        farmersCount: auction.farmers.length,
      })
    }
  } catch (err) {
    console.error('Error in farmers handler', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
