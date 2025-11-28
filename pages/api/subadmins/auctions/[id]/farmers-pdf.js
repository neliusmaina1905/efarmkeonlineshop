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

    // ===== TABLE LAYOUT =====
    const tableLeft = 50
    const tableRight = 545
    const rowHeight = 40 // space for signature

    // Column borders:
    // [#, Name, Phone, Constituency, Ward, No of Goats, Signature]
    const colBorders = [
      tableLeft,        // 0  left edge
      tableLeft + 25,   // 1  #
      tableLeft + 155,  // 2  Name
      tableLeft + 260,  // 3  Phone
      tableLeft + 350,  // 4  Constituency
      tableLeft + 430,  // 5  Ward
      tableLeft + 500,  // 6  No of Goats
      tableRight,       // 7  Signature
    ]

    function colWidth(i) {
      return colBorders[i + 1] - colBorders[i]
    }

    function drawRowGrid(y) {
      const yBottom = y + rowHeight
      // top & bottom lines
      doc.moveTo(tableLeft, y).lineTo(tableRight, y).stroke()
      doc.moveTo(tableLeft, yBottom).lineTo(tableRight, yBottom).stroke()
      // vertical lines
      colBorders.forEach((x) => {
        doc.moveTo(x, y).lineTo(x, yBottom).stroke()
      })
    }

    // ===== HEADER ROW =====
    let y = doc.y + 5
    doc.font('Helvetica-Bold').fontSize(10)

    drawRowGrid(y)
    const headerY = y + 8

    doc.text('#', colBorders[0] + 5, headerY, {
      width: colWidth(0) - 10,
    })
    doc.text('Name', colBorders[1] + 5, headerY, {
      width: colWidth(1) - 10,
    })
    doc.text('Phone', colBorders[2] + 5, headerY, {
      width: colWidth(2) - 10,
    })
    doc.text('Constituency', colBorders[3] + 5, headerY, {
      width: colWidth(3) - 10,
    })
    doc.text('Ward', colBorders[4] + 5, headerY, {
      width: colWidth(4) - 10,
    })
    doc.text('No of Goats', colBorders[5] + 5, headerY, {
      width: colWidth(5) - 10,
      align: 'center',
    })
    doc.text('Signature', colBorders[6] + 5, headerY, {
      width: colWidth(6) - 10,
    })

    // ===== BODY ROWS =====
    doc.font('Helvetica').fontSize(9)
    y += rowHeight

    farmers.forEach((f, idx) => {
      // New page if needed
      if (y + rowHeight > 780) {
        doc.addPage()
        y = 50

        // redraw header on new page
        doc.font('Helvetica-Bold').fontSize(10)
        drawRowGrid(y)
        const newHeaderY = y + 8

        doc.text('#', colBorders[0] + 5, newHeaderY, {
          width: colWidth(0) - 10,
        })
        doc.text('Name', colBorders[1] + 5, newHeaderY, {
          width: colWidth(1) - 10,
        })
        doc.text('Phone', colBorders[2] + 5, newHeaderY, {
          width: colWidth(2) - 10,
        })
        doc.text('Constituency', colBorders[3] + 5, newHeaderY, {
          width: colWidth(3) - 10,
        })
        doc.text('Ward', colBorders[4] + 5, newHeaderY, {
          width: colWidth(4) - 10,
        })
        doc.text('No of Goats', colBorders[5] + 5, newHeaderY, {
          width: colWidth(5) - 10,
          align: 'center',
        })
        doc.text('Signature', colBorders[6] + 5, newHeaderY, {
          width: colWidth(6) - 10,
        })

        doc.font('Helvetica').fontSize(9)
        y += rowHeight
      }

      drawRowGrid(y)
      const rowTextY = y + 10
      const goats = Number(f.goatsSupplied || 0)

      // # column
      doc.text(String(idx + 1), colBorders[0] + 5, rowTextY, {
        width: colWidth(0) - 10,
      })

      // Name
      doc.text(f.name || '', colBorders[1] + 5, rowTextY, {
        width: colWidth(1) - 10,
      })

      // Phone
      doc.text(f.phone || '', colBorders[2] + 5, rowTextY, {
        width: colWidth(2) - 10,
      })

      // Constituency
      doc.text(f.constituency || '', colBorders[3] + 5, rowTextY, {
        width: colWidth(3) - 10,
      })

      // Ward
      doc.text(f.ward || '', colBorders[4] + 5, rowTextY, {
        width: colWidth(4) - 10,
      })

      // No of Goats
      doc.text(String(goats || ''), colBorders[5] + 5, rowTextY, {
        width: colWidth(5) - 10,
        align: 'center',
      })

      // Signature image (base64 PNG)
      if (f.signature) {
        try {
          const base64 = f.signature.split(',')[1] || f.signature
          const imgBuffer = Buffer.from(base64, 'base64')
          const sigWidth = colWidth(6) - 10
          const sigHeight = rowHeight - 12

          doc.image(imgBuffer, colBorders[6] + 5, y + 6, {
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
