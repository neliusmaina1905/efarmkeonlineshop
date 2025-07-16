//pages/api/auctions/index.js
import dbConnect from '../../../lib/mongodb'
import Auction from '../../../models/Auction'

export default async function handler(req, res) {
  await dbConnect()
  const { method, query } = req

  if (method === 'GET') {
    const filter = {}
    if (query.upcoming === 'true') {
      filter.startTime = { $gte: new Date() }
    }
    const all = await Auction.find(filter)
      .sort({ startTime: 1 })
      .lean()
    return res.status(200).json(
      all.map(a => ({
        _id:       a._id.toString(),
        title:     a.title,
        location:  a.location,
        startTime: a.startTime.toISOString(),
        endTime:   a.endTime.toISOString(),
      }))
    )
  }

  if (method === 'POST') {
    const { title, description, location, startTime, endTime, reservePrice, items } = req.body
    const a = await Auction.create({
      title,
      description,
      location,
      startTime:    new Date(startTime),
      endTime:      new Date(endTime),
      reservePrice,
      items,
    })
    return res.status(201).json({ _id: a._id.toString() })
  }

  res.setHeader('Allow', ['GET','POST'])
  res.status(405).end(`Method ${method} Not Allowed`)
}
