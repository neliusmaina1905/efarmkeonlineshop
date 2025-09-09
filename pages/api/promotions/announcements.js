// pages/api/promotions/announcements.js
import dbConnect from '../../../lib/dbConnect'
import Announcement from '../../../models/Announcement'

export default async function handler(req, res) {
  await dbConnect()

  switch (req.method) {
    case 'GET':
      try {
        const anns = await Announcement.find().sort({ createdAt: -1 })
        return res.status(200).json(anns)
      } catch (err) {
        return res.status(500).json({ error: 'Failed to load announcements' })
      }

    case 'POST':
      try {
        const { title, message } = req.body
        if (!title || !message) {
          return res.status(400).json({ error: 'Title and message required' })
        }
        const ann = await Announcement.create({ title, message })
        return res.status(201).json(ann)
      } catch (err) {
        return res.status(500).json({ error: 'Failed to create announcement' })
      }

    default:
      res.setHeader('Allow', ['GET', 'POST'])
      return res.status(405).end(`Method ${req.method} Not Allowed`)
  }
}
