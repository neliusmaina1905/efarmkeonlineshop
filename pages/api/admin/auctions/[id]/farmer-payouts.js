// pages/api/admin/auctions/[id]/farmer-payouts.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import Product from '../../../../../models/Product'
import mongoose from 'mongoose'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../../auth/[...nextauth]'
import { computeLotSplit } from '../../../../../lib/revenue'

function normalizePhone(p = '') {
  return p.replace(/\D+/g, '')
}

export default async function handler(req, res) {
  const { id } = req.query

  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res
      .status(405)
      .json({ error: `Method ${req.method} Not Allowed` })
  }

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid auction id' })
  }

  // ✅ only admin / subadmin
  const session = await getServerSession(req, res, authOptions)
  const role = session?.user?.role || 'guest'
  if (!['admin', 'subadmin'].includes(role)) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  await dbConnect()

  const auction = await Auction.findById(id).lean()
  if (!auction) {
    return res.status(404).json({ error: 'Auction not found' })
  }

  // For payout we normally care about SOLD goats
  const products = await Product.find({
    auction: id,
    source: 'auction',
    sold: true, // only sold lots
    archived: { $ne: true },
    'farmer.phone': { $exists: true, $ne: '' },
  })
    .select('price quantity farmer')
    .lean()

  const byFarmer = new Map()
  const grandTotals = {
    gross: 0,
    county: 0,
    platform: 0,
    farmerNet: 0,
    goats: 0,
  }

  for (const p of products) {
    const farmer = p.farmer || {}
    const normPhone = normalizePhone(farmer.phone || '')
    const key = normPhone || (farmer.name || 'unknown')

    const qty = Number(p.quantity || 0) || 0
    if (!qty) continue

    const { totals } = computeLotSplit(
      { price: p.price, quantity: qty },
      auction
    )

    if (!byFarmer.has(key)) {
      byFarmer.set(key, {
        farmerName: farmer.name || 'Unknown farmer',
        phone: farmer.phone || '',
        constituency: farmer.constituency || '',
        ward: farmer.ward || '',
        totalGoats: 0,
        gross: 0,
        county: 0,
        platform: 0,
        farmerNet: 0,
      })
    }

    const row = byFarmer.get(key)
    row.totalGoats += qty
    row.gross += totals.gross
    row.county += totals.county
    row.platform += totals.platform
    row.farmerNet += totals.farmerNet

    grandTotals.goats += qty
    grandTotals.gross += totals.gross
    grandTotals.county += totals.county
    grandTotals.platform += totals.platform
    grandTotals.farmerNet += totals.farmerNet
  }

  const summary = Array.from(byFarmer.values()).map((row) => ({
    ...row,
    gross: Math.round(row.gross),
    county: Math.round(row.county),
    platform: Math.round(row.platform),
    farmerNet: Math.round(row.farmerNet),
  }))

  return res.status(200).json({
    auctionId: auction._id.toString(),
    auctionTitle: auction.title,
    revenueConfig: auction.revenueConfig || null,
    summary,
    grandTotals: {
      goats: grandTotals.goats,
      gross: Math.round(grandTotals.gross),
      county: Math.round(grandTotals.county),
      platform: Math.round(grandTotals.platform),
      farmerNet: Math.round(grandTotals.farmerNet),
    },
  })
}
