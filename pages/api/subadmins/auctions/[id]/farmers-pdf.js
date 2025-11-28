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

    // PDF headers
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader(
      'Content-Disposition',
      `inline; filename="farmers-${auction._id.toString()}.pdf"`
    )

    const doc = new PDFDocument({ margin: 50, size: 'A4' })
    doc.pipe(res)

    // Header with logo (optional)
    try {
      const logoPath = path.join(process.cwd(), 'public', 'logo.png')
      if (fs.existsSync(logoPath)) {
        doc.image(logoPath, 50, 40, { width: 70 })
      }
    } catch (e) {
      console.error('Logo load failed (safe to ignore):', e.message)
    }

    // Title + auction info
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

    // TABLE with grid + signature column
    const tableLeft = 50
    const tableRight = 545
    const rowHeight = 40 // a bit taller for signatures

    // Column borders (7 columns: #, Name, Phone, Constituency, Ward, No of Goats, Signature)
    const colBorders = [
      tableLeft,             // 0 left
      tableLeft + 20,        // #
      tableLeft + 130,       // Name
      tableLeft + 220,       // Phone
      tableLeft + 300,       // Constituency
      tableLeft + 370,       // Ward
      tableLeft + 440,       // No of Goats
      tableRight,            // Signature (right edge)
    ]

    const colX = {
      index: tableLeft + 6,
      name: tableLeft + 26,
      phone: tableLeft + 136,
      constituency: tableLeft + 226,
      ward: tableLeft + 306,
      goats: tableLeft + 446,
      // signature column will be drawn using colBorders[6]..colBorders[7]
    }

    function drawRowGrid(y) {
      const yBottom = y + rowHeight
      // top & bottom lines
      doc.moveTo(tableLeft, y).lineTo(tableRight, y).stroke()
      doc.moveTo(tableLeft, yBottom).lineTo(tableRight, yBottom).stroke()
      // vertical column lines
      colBorders.forEach((x) => {
        doc.moveTo(x, y).lineTo(x, yBottom).stroke()
      })
    }

    // Header row
    let y = doc.y + 5

    doc.fontSize(10).font('Helvetica-Bold')

    drawRowGrid(y)
    const headerTextY = y + 8

    doc.text('#', colX.index, headerTextY)
    doc.text('Name', colX.name, headerTextY)
    doc.text('Phone', colX.phone, headerTextY)
    doc.text('Constituency', colX.constituency, headerTextY)
    doc.text('Ward', colX.ward, headerTextY)
    doc.text('No of Goats', colX.goats - 10, headerTextY, {
      width: 70,
      align: 'right',
    })
    doc.text('Signature', colBorders[6] + 5, headerTextY)

    // Body
    doc.font('Helvetica').fontSize(9)
    y += rowHeight

    farmers.forEach((f, idx) => {
      // New page if needed
      if (y + rowHeight > 780) {
        doc.addPage()
        y = 50

        // redraw header row on new page
        drawRowGrid(y)
        const newHeaderY = y + 8
        doc.font('Helvetica-Bold').fontSize(10)
        doc.text('#', colX.index, newHeaderY)
        doc.text('Name', colX.name, newHeaderY)
        doc.text('Phone', colX.phone, newHeaderY)
        doc.text('Constituency', colX.constituency, newHeaderY)
        doc.text('Ward', colX.ward, newHeaderY)
        doc.text('No of Goats', colX.goats - 10, newHeaderY, {
          width: 70,
          align: 'right',
        })
        doc.text('Signature', colBorders[6] + 5, newHeaderY)

        doc.font('Helvetica').fontSize(9)
        y += rowHeight
      }

      drawRowGrid(y)
      const rowTextY = y + 10
      const goats = Number(f.goatsSupplied || 0)

      doc.text(String(idx + 1), colX.index, rowTextY)
      doc.text(f.name || '', colX.name, rowTextY, { width: 100 })
      doc.text(f.phone || '', colX.phone, rowTextY, { width: 80 })
      doc.text(f.constituency || '', colX.constituency, rowTextY, {
        width: 70,
      })
      doc.text(f.ward || '', colX.ward, rowTextY, { width: 60 })
      doc.text(String(goats || ''), colX.goats - 10, rowTextY, {
        width: 70,
        align: 'right',
      })

      // Signature image, if present (base64 PNG)
      if (f.signature) {
        try {
          const base64 = f.signature.split(',')[1] || f.signature
          const imgBuffer = Buffer.from(base64, 'base64')
          const sigWidth = colBorders[7] - colBorders[6] - 8
          const sigHeight = rowHeight - 12

          doc.image(imgBuffer, colBorders[6] + 4, y + 6, {
            width: sigWidth,
            height: sigHeight,
          })
        } catch (e) {
          console.error('Failed to render signature image:', e.message)
        }
      }

      y += rowHeight
    })

    doc.end()
  } catch (err) {
    console.error('Error generating farmers PDF', err)
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to generate PDF' })
    }
  }
}
