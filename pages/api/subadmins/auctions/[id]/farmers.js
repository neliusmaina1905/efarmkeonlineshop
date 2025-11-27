// pages/api/subadmins/auctions/[id]/farmers.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import Product from '../../../../../models/Product'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    await dbConnect()

    const { id } = req.query
    const {
      farmerName,
      farmerPhone,
      constituency = '',
      ward = '',
      goatsSupplied,
    } = req.body || {}

    const goats = Number(goatsSupplied)

    if (!farmerName || !farmerPhone || !goats || goats < 1) {
      return res.status(400).json({
        error:
          'Farmer name, phone and a valid number of goats (>= 1) are required.',
      })
    }

    const auction = await Auction.findById(id)
    if (!auction) {
      return res.status(404).json({ error: 'Auction not found' })
    }

    // 1) Record farmer entry (not exposed publicly)
    auction.farmers.push({
      name: farmerName,
      phone: farmerPhone,
      constituency,
      ward,
      goatsSupplied: goats,
    })

    auction.totalGoatsSupplied = (auction.totalGoatsSupplied || 0) + goats

    // 2) Create or update ONE generic product for this auction
    //    This is what buyers see & purchase.
    let aggregateProduct = null

    if (auction.items && auction.items.length > 0) {
      // use the first linked product as the auction sale lot
      aggregateProduct = await Product.findById(auction.items[0])
    }

    if (!aggregateProduct) {
      // create a new generic product
      aggregateProduct = new Product({
        name: `${auction.title} goats`,
        price: 0, // or whatever placeholder you want
        quantity: auction.totalGoatsSupplied,
        gender: 'Mixed',
        ageRange: 'Mixed',
        description: `Goats available for ${auction.title} in ${auction.location || ''}`,
        images: [],

        // if your Product schema has other required fields, fill them here
        // e.g. category: 'Goats', source: 'auction',
      })

      await aggregateProduct.save()

      // link it to the auction
      auction.items = [aggregateProduct._id]
    } else {
      // just update the quantity to reflect the new total
      aggregateProduct.quantity = auction.totalGoatsSupplied
      await aggregateProduct.save()
    }

    await auction.save()

    return res.status(201).json({
      ok: true,
      auctionId: auction._id.toString(),
      totalGoatsSupplied: auction.totalGoatsSupplied,
    })
  } catch (err) {
    console.error('Error saving farmer entry:', err)
    return res.status(500).json({ error: 'Server error, please try again.' })
  }
}
