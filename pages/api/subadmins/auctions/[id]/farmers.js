// pages/api/subadmins/auctions/[id]/farmers.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'

export default async function handler(req, res) {
  // Only allow POST from the sub-admin form
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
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

    await auction.save()

    // Always return JSON so the client can call res.json() safely
    return res.status(201).json({
      ok: true,
      totalGoatsSupplied: auction.totalGoatsSupplied,
      farmersCount: auction.farmers.length,
    })
  } catch (err) {
    console.error('Error saving farmer entry', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
