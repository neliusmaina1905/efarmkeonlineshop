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

    // ── TABLE SETUP (with grid) ───────────────────────────────────────────
    const tableLeft = 50
    const tableRight = 545
    const tableWidth = tableRight - tableLeft
    const rowHeight = 18

    // Column borders (x positions)
    const colBorders = [
      tableLeft,      // left edge
      tableLeft + 20, // after #
      tableLeft + 135, // after Name
      tableLeft + 255, // after Phone
      tableLeft + 355, // after Constituency
      tableLeft + 440, // after Ward
      tableRight,     // right edge
    ]

    // Text positions inside cells
    const colX = {
      index: tableLeft + 6,
      name: tableLeft + 24,
      phone: tableLeft + 140,
      constituency: tableLeft + 260,
      ward: tableLeft + 360,
      goats: tableLeft + 450,
    }

    // Helper: draw the grid for one row (top+bottom lines & verticals)
    function drawRowGrid(y) {
      const yBottom = y + rowHeight
      // horizontal top & bottom
      doc.moveTo(tableLeft, y).lineTo(tableRight, y).stroke()
      doc.moveTo(tableLeft, yBottom).lineTo(tableRight, yBottom).stroke()
      // verticals
      colBorders.forEach((x) => {
        doc.moveTo(x, y).lineTo(x, yBottom).stroke()
      })
    }

    // ── TABLE HEADER ──────────────────────────────────────────────────────
    let y = doc.y + 5

    doc.fontSize(10).font('Helvetica-Bold')

    // Draw header grid row
    drawRowGrid(y)

    const headerTextY = y + 4

    doc.text('#', colX.index, headerTextY)
    doc.text('Name', colX.name, headerTextY)
    doc.text('Phone', colX.phone, headerTextY)
    doc.text('Constituency', colX.constituency, headerTextY)
    doc.text('Ward', colX.ward, headerTextY)
    doc.text('Goats', colX.goats, headerTextY, { width: 40, align: 'right' })

    // ── TABLE BODY (rows in cells) ────────────────────────────────────────
    doc.font('Helvetica').fontSize(9)
    y += rowHeight

    farmers.forEach((f, idx) => {
      // Simple page-break handling
      if (y + rowHeight > 780) {
        doc.addPage()
        y = 50

        // re-draw header on new page
        drawRowGrid(y)
        const newHeaderY = y + 4
        doc.font('Helvetica-Bold').fontSize(10)
        doc.text('#', colX.index, newHeaderY)
        doc.text('Name', colX.name, newHeaderY)
        doc.text('Phone', colX.phone, newHeaderY)
        doc.text('Constituency', colX.constituency, newHeaderY)
        doc.text('Ward', colX.ward, newHeaderY)
        doc.text('Goats', colX.goats, newHeaderY, { width: 40, align: 'right' })
        doc.font('Helvetica').fontSize(9)
        y += rowHeight
      }

      drawRowGrid(y)

      const rowTextY = y + 4
      const goats = Number(f.goatsSupplied || 0)

      doc.text(String(idx + 1), colX.index, rowTextY)
      doc.text(f.name || '', colX.name, rowTextY, { width: 110 })
      doc.text(f.phone || '', colX.phone, rowTextY, { width: 100 })
      doc.text(f.constituency || '', colX.constituency, rowTextY, { width: 95 })
      doc.text(f.ward || '', colX.ward, rowTextY, { width: 80 })
      doc.text(String(goats || ''), colX.goats, rowTextY, {
        width: 40,
        align: 'right',
      })

      y += rowHeight
    })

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
