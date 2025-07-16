//pages/api/auctions/[id].js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'
import mongoose from 'mongoose'

export default async function handler(req, res) {
  const { method, query:{id} } = req
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error:'Invalid ID' })
  }
  await dbConnect()

  if (method === 'GET') {
    const a = await Auction.findById(id).lean()
    if (!a) return res.status(404).end()
    return res.json({
      _id:          a._id.toString(),
      title:        a.title,
      description:  a.description,
      location:     a.location,
      startTime:    a.startTime.toISOString(),
      endTime:      a.endTime.toISOString(),
      reservePrice: a.reservePrice,
      items:        a.items.map(x => x.toString()),
      isActive:     a.isActive,
    })
  }

  if (method === 'PUT') {
    const update = { ...req.body }
    if (update.startTime) update.startTime = new Date(update.startTime)
    if (update.endTime)   update.endTime   = new Date(update.endTime)
    const a = await Auction.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true
    }).lean()
    if (!a) return res.status(404).end()
    return res.status(200).json({ _id: a._id.toString() })
  }

  if (method === 'DELETE') {
    await Auction.findByIdAndDelete(id)
    return res.status(204).end()
  }

  res.setHeader('Allow', ['GET','PUT','DELETE'])
  res.status(405).end(`Method ${method} Not Allowed`)
}
