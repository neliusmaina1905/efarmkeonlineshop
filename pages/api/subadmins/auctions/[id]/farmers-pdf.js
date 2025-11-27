// pages/api/subadmins/auctions/[id]/farmers-pdf.js
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../../auth/[...nextauth]'
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import PDFDocument from 'pdfkit'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).send('Method not allowed')
  }

  // Auth: only admin / subadmin
  const session = await getServerSession(req, res, authOptions)
  const role = session?.user?.role || 'user'
  if (!session || (role !== 'admin' && role !== 'subadmin')) {
    return res.status(401).send('Unauthorized')
  }

  try {
    await dbConnect()
    const { id } = req.query

    const auction = await Auction.findById(id).lean()
    if (!auction) {
      return res.status(404).send('Auction not found')
    }

    const farmers = (auction.farmers || []).map((f, idx) => ({
      index: idx + 1,
      name: f.name || '',
      phone: f.phone || '',
      constituency: f.constituency || '',
      ward: f.ward || '',
      goatsSupplied: f.goatsSupplied || 0,
    }))

    // Prepare response as PDF download
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="auction-${id}-farmers.pdf"`
    )

    const doc = new PDFDocument({ size: 'A4', margin: 40 })
    doc.pipe(res)

    // Header
    doc.fontSize(18).text(auction.title || 'Auction Farmers', {
      align: 'center',
    })
    doc.moveDown(0.5)
    doc.fontSize(11)
    doc.text(`Location: ${auction.location || ''}`)
    if (auction.startTime) {
      doc.text(`Starts:   ${new Date(auction.startTime).toLocaleString()}`)
    }
    if (auction.endTime) {
      doc.text(`Ends:     ${new Date(auction.endTime).toLocaleString()}`)
    }
    doc.text(`Total goats supplied: ${auction.totalGoatsSupplied || 0}`)
    doc.moveDown(1)

    // Table header
    doc.fontSize(11).text('Farmers List', { underline: true })
    doc.moveDown(0.5)

    const startX = doc.x
    const widths = [25, 130, 100, 100, 80, 60] // approximate column widths

    const row = (values) => {
      let x = startX
      values.forEach((val, i) => {
        doc.text(String(val), x, doc.y, {
          width: widths[i],
          continued: i !== values.length - 1,
        })
        x += widths[i]
      })
      doc.moveDown(0.3)
    }

    // Header row
    doc.font('Helvetica-Bold')
    row(['#', 'Name', 'Phone', 'Constituency', 'Ward', 'Goats'])
    doc.font('Helvetica')

    farmers.forEach((f) => {
      row([
        f.index,
        f.name,
        f.phone,
        f.constituency,
        f.ward,
        f.goatsSupplied,
      ])
    })

    if (farmers.length === 0) {
      doc.text('No farmers recorded for this auction yet.')
    }

    doc.end()
  } catch (err) {
    console.error('Error generating PDF', err)
    if (!res.headersSent) {
      res.status(500).send('Failed to generate PDF')
    }
  }
}
