// pages/api/subadmins/auctions/[id]/farmers.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import Product from '../../../../../models/Product'   // 👈 Step 2: import Product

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

    // ---------- Step 3: AUTO-CREATE / UPDATE THE ONLINE LOT PRODUCT ----------
    // 1) Find an existing lot for this auction (if any)
    let lot = await Product.findOne({ auction: auction._id })

    if (!lot) {
      // 2a) No lot yet -> create one
      lot = await Product.create({
        name: auction.title || 'Auction Goats',
        description: `Online sale lot for ${auction.title || 'this auction'}.`,
        price: 0, // admin can later edit price in the normal admin product screen
        quantity: auction.totalGoatsSupplied,   // total goats from all farmers
        images: [],                             // can be edited later
        source: 'auction',                      // 👈 unlocks auction transport flow
        auction: auction._id,
      })
    } else {
      // 2b) Lot exists -> just update quantity to match new total
      lot.quantity = auction.totalGoatsSupplied
      await lot.save()
    }

    // 3) Make sure this lot is linked in the auction.items array
    const lotIdStr = lot._id.toString()
    if (!auction.items.some(i => i.toString() === lotIdStr)) {
      auction.items.push(lot._id)
    }
    // ---------- end lot auto-upsert ----------

    await auction.save()

    // Always return JSON so the client can call res.json() safely
    return res.status(201).json({
      ok: true,
      auctionId: auction._id.toString(),
      totalGoatsSupplied: auction.totalGoatsSupplied,
      farmersCount: auction.farmers.length,
      lotId: lot._id.toString(),
    })
  } catch (err) {
    console.error('Error saving farmer entry', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
