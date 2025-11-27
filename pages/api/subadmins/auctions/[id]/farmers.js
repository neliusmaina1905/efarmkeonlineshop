// pages/api/subadmins/auctions/[id]/farmers.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'

export default async function handler(req, res) {
  // Only allow POST
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res
      .status(405)
      .json({ error: `Method ${req.method} not allowed` })
  }

  const { id } = req.query
  const {
    farmerName,
    farmerPhone,
    constituency,
    ward,
    goatsSupplied,
  } = req.body || {}

  if (!id) {
    return res.status(400).json({ error: 'Missing auction id' })
  }

  if (!farmerName || !farmerPhone || goatsSupplied == null) {
    return res.status(400).json({
      error: 'farmerName, farmerPhone and goatsSupplied are required',
    })
  }

  const goats = Number(goatsSupplied)
  if (!Number.isFinite(goats) || goats < 1) {
    return res
      .status(400)
      .json({ error: 'goatsSupplied must be a positive number' })
  }

  try {
    await dbConnect()

    const update = {
      $push: {
        farmers: {
          name: farmerName,
          phone: farmerPhone,
          constituency: constituency || '',
          ward: ward || '',
          goatsSupplied: goats,
        },
      },
      $inc: { totalGoatsSupplied: goats },
    }

    const auction = await Auction.findByIdAndUpdate(id, update, {
      new: true,
    })

    if (!auction) {
      return res.status(404).json({ error: 'Auction not found' })
    }

    // ALWAYS return JSON here
    return res.status(201).json({
      ok: true,
      auctionId: auction._id.toString(),
      totalGoatsSupplied: auction.totalGoatsSupplied,
    })
  } catch (err) {
    console.error('Error saving farmer entry', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
