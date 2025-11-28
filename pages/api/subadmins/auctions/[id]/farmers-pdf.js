// pages/api/subadmins/auctions/[id]/farmers-pdf.js
import PDFDocument from 'pdfkit'
import fs from 'fs'
import path from 'path'
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    await dbConnect()
    const { id } = req.query

    const auction = await Auction.findById(id).lean()
    if (!auction) {
      return res.status(404).json({ error: 'Auction not found' })
    }

    const farmers = Array.isArray(auction.farmers) ? auction.farmers : []

    // HTTP headers for PDF
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader(
      'Content-Disposition',
      `inline; filename="farmers-${auction._id.toString()}.pdf"`
    )

    const doc = new PDFDocument({ margin: 50, size: 'A4' })
    doc.pipe(res)

    // ── HEADER: logo + title ──────────────────────────────────────────────
    try {
      const logoPath = path.join(process.cwd(), 'public', 'logo.png')
      if (fs.existsSync(logoPath)) {
        doc.image(logoPath, 50, 40, { width: 70 })
      }
    } catch (e) {
      // if logo missing, silently ignore
      console.error('Logo load failed (safe to ignore):', e.message)
    }

    doc
      .fontSize(18)
      .text('EfarmerKE – Farmers Summary', 140, 50, { align: 'left' })
      .moveDown(0.5)

    doc
      .fontSize(12)
      .text(`Auction: ${auction.title || 'Untitled Auction'}`, { align: 'left' })
      .text(`Location: ${auction.location || 'N/A'}`)
      .text(
        `Dates: ${
          auction.startTime
            ? new Date(auction.startTime).toLocaleString('en-KE')
            : 'N/A'
        }  →  ${
          auction.endTime
            ? new Date(auction.endTime).toLocaleString('en-KE')
            : 'N/A'
        }`
      )

    doc.moveDown(1)
    doc
      .moveTo(50, doc.y)
      .lineTo(545, doc.y)
      .stroke()

    doc.moveDown(1)

    // ── TABLE HEADER ──────────────────────────────────────────────────────
    const tableTop = doc.y
    const rowHeight = 18

    const col = {
      index: 50,
      name: 70,
      phone: 200,
      constituency: 300,
      ward: 390,
      goats: 470,
      price: 520,
    }

    doc.fontSize(10).font('Helvetica-Bold')
    doc.text('#', col.index, tableTop)
    doc.text('Name', col.name, tableTop)
    doc.text('Phone', col.phone, tableTop)
    doc.text('Constituency', col.constituency, tableTop)
    doc.text('Ward', col.ward, tableTop)
    doc.text('Goats', col.goats, tableTop, { width: 40, align: 'right' })
    doc.text('KSh/goat', col.price, tableTop, { width: 60, align: 'right' })

    doc.moveTo(50, tableTop + rowHeight - 4)
      .lineTo(545, tableTop + rowHeight - 4)
      .stroke()

    // ── TABLE BODY ────────────────────────────────────────────────────────
    doc.font('Helvetica').fontSize(9)

    let y = tableTop + rowHeight
    let totalGoats = 0
    let totalValue = 0
    let hasPrice = false

    const formatMoney = (v) =>
      (v || 0).toLocaleString('en-KE', { maximumFractionDigits: 0 })

    farmers.forEach((f, idx) => {
      // simple page break handling
      if (y > 750) {
        doc.addPage()
        y = 50
      }

      const goats = Number(f.goatsSupplied || 0)
      const pricePerGoat = Number(f.pricePerGoat || 0)

      totalGoats += goats
      if (pricePerGoat > 0) {
        hasPrice = true
        totalValue += goats * pricePerGoat
      }

      doc.text(String(idx + 1), col.index, y)
      doc.text(f.name || '', col.name, y, { width: 120 })
      doc.text(f.phone || '', col.phone, y, { width: 90 })
      doc.text(f.constituency || '', col.constituency, y, { width: 80 })
      doc.text(f.ward || '', col.ward, y, { width: 70 })
      doc.text(String(goats || ''), col.goats, y, {
        width: 40,
        align: 'right',
      })
      doc.text(
        pricePerGoat ? formatMoney(pricePerGoat) : '',
        col.price,
        y,
        { width: 60, align: 'right' }
      )

      y += rowHeight
    })

    // ── TOTALS SECTION ────────────────────────────────────────────────────
    doc.moveDown(2)
    doc.font('Helvetica-Bold').fontSize(11)
    doc.text(`Total farmers: ${farmers.length}`)
    doc.text(`Total goats supplied: ${totalGoats}`)

    if (hasPrice) {
      doc.text(
        `Estimated total value (farm-gate): KSh ${formatMoney(totalValue)}`
      )
    }

    // ── SIGNATURE BLOCK ───────────────────────────────────────────────────
    doc.moveDown(3)
    doc.font('Helvetica').fontSize(11)
    doc.text('Prepared by: ______________________________')
    doc.moveDown(1)
    doc.text('Signature:   ______________________________')
    doc.moveDown(1)
    doc.text(
      `Date:        ${new Date().toLocaleDateString('en-KE')}`
    )

    doc.end()
  } catch (err) {
    console.error('Error generating farmers PDF:', err)
    if (!res.headersSent) {
      return res
        .status(500)
        .json({ error: 'Failed to generate farmers PDF.' })
    }
  }
}
