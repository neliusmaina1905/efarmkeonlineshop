// pages/api/auctions/[id]/index.js
import dbConnect from '../../../../lib/dbConnect'
import Auction from '../../../../models/Auction'

export const config = {
  api: { bodyParser: { sizeLimit: '2mb' } },
}

export default async function handler(req, res) {
  await dbConnect()
  const { id } = req.query

  try {
    if (req.method === 'GET') {
      const doc = await Auction.findById(id)
      if (!doc) return res.status(404).json({ error: 'Auction not found' })
      return res.status(200).json(doc)
    }

    if (req.method === 'PUT' || req.method === 'PATCH') {
      const update = normalizeUpdate(req.body || {})
      const doc = await Auction.findByIdAndUpdate(id, update, {
        new: true,
        runValidators: true,
      })
      if (!doc) return res.status(404).json({ error: 'Auction not found' })
      return res.status(200).json(doc)
    }

    if (req.method === 'DELETE') {
      const doc = await Auction.findByIdAndDelete(id)
      if (!doc) return res.status(404).json({ error: 'Auction not found' })
      return res.status(204).end()
    }

    res.setHeader('Allow', ['GET', 'PUT', 'PATCH', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (err) {
    console.error('AUCTIONS [id] error:', err)
    return res.status(500).json({ error: 'Server error' })
  }
}

/**
 * Coerce/clean incoming fields from the admin form.
 * - Accepts ISO strings for startTime/endTime.
 * - Converts reservePrice to Number.
 * - Includes externalLink + externalLinkLabel.
 * - Ignores undefined fields (PATCH-like behavior even for PUT).
 */
function normalizeUpdate(body) {
  const out = {}

  // basic strings
  if (typeof body.title === 'string') out.title = body.title.trim()
  if (typeof body.description === 'string') out.description = body.description
  if (typeof body.location === 'string') out.location = body.location

  // dates
  if (body.startTime) {
    const d = new Date(body.startTime)
    if (!isNaN(d.getTime())) out.startTime = d
  }
  if (body.endTime) {
    const d = new Date(body.endTime)
    if (!isNaN(d.getTime())) out.endTime = d
  }

  // numbers
  if (body.reservePrice !== undefined && body.reservePrice !== null) {
    const n = Number(body.reservePrice)
    if (!Number.isNaN(n)) out.reservePrice = n
  }

  // arrays / misc
  if (Array.isArray(body.items)) out.items = body.items
  if (typeof body.status === 'string') out.status = body.status
  if (typeof body.isActive === 'boolean') out.isActive = body.isActive

  // NEW: external marketplace button
  if (typeof body.externalLink === 'string') {
    out.externalLink = body.externalLink.trim()
  }
  if (typeof body.externalLinkLabel === 'string') {
    out.externalLinkLabel = body.externalLinkLabel.trim()
  }

  return out
}
