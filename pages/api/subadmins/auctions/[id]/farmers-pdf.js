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

    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader(
      'Content-Disposition',
      `inline; filename="farmers-${auction._id.toString()}.pdf"`
    )

    const doc = new PDFDocument({ margin: 50, size: 'A4' })
    doc.pipe(res)

    const publicDir = path.join(process.cwd(), 'public')

    // --- KCB watermark in the center of the page ---
    try {
      const kcbPath = path.join(publicDir, 'KCB BANK LOGO.png')
      if (fs.existsSync(kcbPath)) {
        const centerX = doc.page.width / 2
        const centerY = doc.page.height / 2

        doc.save()
        doc.opacity(0.08) // nice faint watermark
        doc.rotate(-30, { origin: [centerX, centerY] })
        doc.image(kcbPath, centerX - 150, centerY - 150, {
          width: 300,
        })
        doc.restore()
      }
    } catch (e) {
      console.error('KCB watermark failed (safe to ignore):', e.message)
    }

    // --- Header logos: Efarmer left, Baringo County right ---
    const headerY = 40
    const logoWidth = 70

    try {
      // Left: Efarmer logo
      const efarmerPath = path.join(publicDir, 'logo.png')
      if (fs.existsSync(efarmerPath)) {
        doc.image(efarmerPath, 50, headerY, { width: logoWidth })
      }

      // Right: Baringo County logo
      const baringoPath = path.join(publicDir, 'Baring county logo.png')
      if (fs.existsSync(baringoPath)) {
        const rightX =
          doc.page.width - doc.page.margins.right - logoWidth
        doc.image(baringoPath, rightX, headerY, { width: logoWidth })
      }
    } catch (e) {
      console.error('Header logos load failed (safe to ignore):', e.message)
    }

    // --- Title & auction details ---
    doc
      .fontSize(18)
      .text('EfarmerKE – Farmers Summary', 140, 50, { align: 'left' })
      .moveDown(0.5)

    doc
      .fontSize(12)
      .text(`Auction: ${auction.title || 'Untitled Auction'}`, {
        align: 'left',
      })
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
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke()
    doc.moveDown(1)

    // ===== TABLE LAYOUT =====
    const tableLeft = 50
    const tableRight = 585 // extended to give Signature more room
    const rowHeight = 40

    // [#, Name, Phone, Constituency, Ward, Goats, Signature]
    // widths: 25,150,100,80,70,50,60  = 535 total
    const colBorders = [
      tableLeft, // 0
      tableLeft + 25, // 1  #
      tableLeft + 175, // 2  Name
      tableLeft + 275, // 3  Phone
      tableLeft + 355, // 4  Constituency
      tableLeft + 425, // 5  Ward
      tableLeft + 475, // 6  Goats
      tableRight, // 7  Signature
    ]

    const colWidth = (i) => colBorders[i + 1] - colBorders[i]

    function drawRowGrid(y) {
      const yBottom = y + rowHeight
      doc.moveTo(tableLeft, y).lineTo(tableRight, y).stroke()
      doc.moveTo(tableLeft, yBottom).lineTo(tableRight, yBottom).stroke()
      colBorders.forEach((x) => {
        doc.moveTo(x, y).lineTo(x, yBottom).stroke()
      })
    }

    // ===== HEADER ROW =====
    let y = doc.y + 5
    doc.font('Helvetica-Bold').fontSize(10)

    drawRowGrid(y)
    const headerYRow = y + 8

    doc.text('#', colBorders[0] + 5, headerYRow, {
      width: colWidth(0) - 10,
    })
    doc.text('Name', colBorders[1] + 5, headerYRow, {
      width: colWidth(1) - 10,
    })
    doc.text('Phone', colBorders[2] + 5, headerYRow, {
      width: colWidth(2) - 10,
    })
    doc.text('Constituency', colBorders[3] + 5, headerYRow, {
      width: colWidth(3) - 10,
    })
    doc.text('Ward', colBorders[4] + 5, headerYRow, {
      width: colWidth(4) - 10,
    })
    doc.text('Goats', colBorders[5] + 5, headerYRow, {
      width: colWidth(5) - 10,
      align: 'center',
    })
    doc.text('Signature', colBorders[6] + 5, headerYRow, {
      width: colWidth(6) - 10,
      align: 'center',
    })

    // ===== BODY ROWS =====
    doc.font('Helvetica').fontSize(9)
    y += rowHeight

    farmers.forEach((f, idx) => {
      if (y + rowHeight > 780) {
        // New page
        doc.addPage()

        // Re-draw watermark on new page
        try {
          const kcbPath = path.join(publicDir, 'KCB BANK LOGO.png')
          if (fs.existsSync(kcbPath)) {
            const centerX = doc.page.width / 2
            const centerY = doc.page.height / 2

            doc.save()
            doc.opacity(0.08)
            doc.rotate(-30, { origin: [centerX, centerY] })
            doc.image(kcbPath, centerX - 150, centerY - 150, {
              width: 300,
            })
            doc.restore()
          }
        } catch (e) {
          console.error('KCB watermark failed on new page:', e.message)
        }

        y = 50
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
        doc.text('Goats', colBorders[5] + 5, newHeaderY, {
          width: colWidth(5) - 10,
          align: 'center',
        })
        doc.text('Signature', colBorders[6] + 5, newHeaderY, {
          width: colWidth(6) - 10,
          align: 'center',
        })

        doc.font('Helvetica').fontSize(9)
        y += rowHeight
      }

      drawRowGrid(y)
      const rowTextY = y + 10
      const goats = Number(f.goatsSupplied || 0)

      doc.text(String(idx + 1), colBorders[0] + 5, rowTextY, {
        width: colWidth(0) - 10,
      })
      doc.text(f.name || '', colBorders[1] + 5, rowTextY, {
        width: colWidth(1) - 10,
      })
      doc.text(f.phone || '', colBorders[2] + 5, rowTextY, {
        width: colWidth(2) - 10,
      })
      doc.text(f.constituency || '', colBorders[3] + 5, rowTextY, {
        width: colWidth(3) - 10,
      })
      doc.text(f.ward || '', colBorders[4] + 5, rowTextY, {
        width: colWidth(4) - 10,
      })
      doc.text(String(goats || ''), colBorders[5] + 5, rowTextY, {
        width: colWidth(5) - 10,
        align: 'center',
      })

      // Signature cell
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
