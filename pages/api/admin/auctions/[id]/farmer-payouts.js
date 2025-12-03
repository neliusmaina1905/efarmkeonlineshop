// pages/api/admin/auctions/[id]/farmer-payouts.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import mongoose from 'mongoose'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../../auth/[...nextauth]'
import { computePerGoatSplit } from '../../../../../lib/revenue'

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

  // Admin / subadmin only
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

  const revenueConfig =
    auction.revenueConfig || {
      county: { type: 'percent', value: 11 },
      platform: { type: 'percent', value: 4 },
    }

  const farmers = Array.isArray(auction.farmers) ? auction.farmers : []

  // If no farmers captured yet, just return empty summary
  if (!farmers.length) {
    return res.status(200).json({
      auctionId: auction._id.toString(),
      revenueConfig,
      summary: [],
      grandTotals: {
        goats: 0,
        gross: 0,
        county: 0,
        platform: 0,
        farmerNet: 0,
      },
    })
  }

  const summary = []
  const grandTotals = {
    goats: 0,
    gross: 0,
    county: 0,
    platform: 0,
    farmerNet: 0,
  }

  for (const f of farmers) {
    const goats = Number(f.goatsSupplied || 0)
    const pricePerGoat = Number(f.pricePerGoat || 0)

    const perGoat = computePerGoatSplit(pricePerGoat, revenueConfig)

    const gross = perGoat.gross * goats
    const county = perGoat.county * goats
    const platform = perGoat.platform * goats
    const farmerNet = perGoat.farmerNet * goats

    summary.push({
      farmerName: f.name,
      phone: f.phone,
      constituency: f.constituency || '',
      ward: f.ward || '',
      totalGoats: goats,
      gross,
      county,
      platform,
      farmerNet,
      perGoat, // handy if you ever want to show it in the UI
    })

    grandTotals.goats += goats
    grandTotals.gross += gross
    grandTotals.county += county
    grandTotals.platform += platform
    grandTotals.farmerNet += farmerNet
  }

  // Optionally round totals to whole shillings
  grandTotals.gross = Math.round(grandTotals.gross)
  grandTotals.county = Math.round(grandTotals.county)
  grandTotals.platform = Math.round(grandTotals.platform)
  grandTotals.farmerNet = Math.round(grandTotals.farmerNet)

  return res.status(200).json({
    auctionId: auction._id.toString(),
    revenueConfig,
    summary,
    grandTotals,
  })
}
