// pages/api/admin/auctions/[id]/farmer-payouts-pdf.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import { computePerGoatSplit } from '../../../../../lib/revenue'
import PDFDocument from 'pdfkit'
import path from 'path'
import { promisify } from 'util'
import stream from 'stream'

const pipeline = promisify(stream.pipeline)

const PAGE_BOTTOM = 770

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    await dbConnect()
    const { id } = req.query
    const auction = await Auction.findById(id).lean()

    if (!auction) {
      return res.status(404).json({ error: 'Auction not found' })
    }

    const farmers = auction.farmers || []
    const revenueConfig = auction.revenueConfig || {
      county: { type: 'percent', value: 11 },
      platform: { type: 'percent', value: 4 },
    }

    // compute per-farmer payout
    const rows = farmers.map((f, idx) => {
      const perGoat = computePerGoatSplit(
        f.pricePerGoat || auction.reservePrice || 0,
        revenueConfig
      )
      const qty = Number(f.goatsSupplied || 0)
      const gross = perGoat.gross * qty
      const county = perGoat.county * qty
      const platform = perGoat.platform * qty
      const farmerNet = perGoat.farmerNet * qty

      return {
        index: idx + 1,
        farmerName: f.name || '',
        phone: f.phone || '',
        constituency: f.constituency || '',
        ward: f.ward || '',
        goats: qty,
        gross,
        county,
        platform,
        farmerNet,
        signature: f.signature || '',
      }
    })

    // --- PDF generation ---
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
    })

    res.setHeader(
      'Content-Disposition',
      `inline; filename="auction-${auction._id}-farmer-payouts.pdf"`
    )
    res.setHeader('Content-Type', 'application/pdf')

    // begin streaming the document to the response
    const streamDone = pipeline(doc, res)

    // logos – adjust paths to your /public logos
    const efarmerLogo = path.join(process.cwd(), 'public', 'efarmer-logo.png')
    const countyLogo = path.join(process.cwd(), 'public', 'county-logo.png')

    try {
      doc.image(efarmerLogo, 50, 40, { width: 80 })
    } catch {}
    try {
      doc.image(countyLogo, 460, 40, { width: 80 })
    } catch {}

    doc
      .fontSize(18)
      .font('Helvetica-Bold')
      .text('EfarmerKE – Farmers Summary', 0, 50, {
        align: 'center',
      })

    doc.moveDown(2)

    doc
      .fontSize(11)
      .font('Helvetica-Bold')
      .text(`Auction: `, { continued: true })
      .font('Helvetica')
      .text(auction.title || 'Untitled')

    doc
      .font('Helvetica-Bold')
      .text(`Location: `, { continued: true })
      .font('Helvetica')
      .text(auction.location || '')

    if (auction.startTime || auction.endTime) {
      const start = auction.startTime
        ? new Date(auction.startTime).toLocaleString()
        : ''
      const end = auction.endTime
        ? new Date(auction.endTime).toLocaleString()
        : ''

      doc
        .font('Helvetica-Bold')
        .text(`Dates: `, { continued: true })
        .font('Helvetica')
        .text(`${start}   –   ${end}`)
    }

    doc.moveDown()
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke()

    doc.moveDown()

    const col = {
      idx: 55,
      name: 80,
      phone: 210,
      consti: 310,
      ward: 390,
      goats: 450,
      gross: 490,
      county: 545,
      platform: 600,
      farmer: 660,
    }

    const drawHeaderRow = top => {
      doc.fontSize(9).font('Helvetica-Bold')
      doc.text('#', col.idx, top)
      doc.text('Name', col.name, top)
      doc.text('Phone', col.phone, top)
      doc.text('Constituency', col.consti, top)
      doc.text('Ward', col.ward, top)
      doc.text('Goats', col.goats, top, { width: 40, align: 'right' })
      doc.text('Gross', col.gross, top, { width: 50, align: 'right' })
      doc.text('County', col.county, top, { width: 50, align: 'right' })
      doc.text('Platform', col.platform, top, { width: 55, align: 'right' })
      doc.text('Farmer Net', col.farmer, top, { width: 70, align: 'right' })
    }

    const tableTop = doc.y + 10
    drawHeaderRow(tableTop)

    let y = tableTop + 16
    doc.font('Helvetica')

    const format = n => (n || 0).toLocaleString('en-KE')

    // running totals accumulated as each farmer row is written out
    const totals = { goats: 0, gross: 0, county: 0, platform: 0, farmerNet: 0 }

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]

      if (y > PAGE_BOTTOM) {
        // ran out of room: open a fresh page and re-draw the column headers,
        // then move on to lay out the remaining farmers
        doc.addPage()
        y = 60
        drawHeaderRow(y)
        y += 16
        doc.fontSize(9).font('Helvetica')
        continue
      }

      doc.text(r.index, col.idx, y)
      doc.text(r.farmerName, col.name, y, { width: 120 })
      doc.text(r.phone, col.phone, y, { width: 90 })
      doc.text(r.constituency, col.consti, y, { width: 70 })
      doc.text(r.ward, col.ward, y, { width: 50 })
      doc.text(r.goats, col.goats, y, { width: 40, align: 'right' })
      doc.text(format(r.gross), col.gross, y, { width: 50, align: 'right' })
      doc.text(format(r.county), col.county, y, { width: 50, align: 'right' })
      doc.text(format(r.platform), col.platform, y, { width: 55, align: 'right' })
      doc.text(format(r.farmerNet), col.farmer, y, { width: 70, align: 'right' })

      totals.goats += r.goats
      totals.gross += r.gross
      totals.county += r.county
      totals.platform += r.platform
      totals.farmerNet += r.farmerNet

      y += 16
    }

    // totals row
    if (y > PAGE_BOTTOM) {
      doc.addPage()
      y = 60
    }

    doc.moveTo(50, y + 2).lineTo(545, y + 2).stroke()

    doc.fontSize(9).font('Helvetica-Bold')
    doc.text('Totals', col.name, y + 6)
    doc.text(totals.goats, col.goats, y + 6, { width: 40, align: 'right' })
    doc.text(format(totals.gross), col.gross, y + 6, { width: 50, align: 'right' })
    doc.text(format(totals.county), col.county, y + 6, { width: 50, align: 'right' })
    doc.text(format(totals.platform), col.platform, y + 6, { width: 55, align: 'right' })
    doc.text(format(totals.farmerNet), col.farmer, y + 6, { width: 70, align: 'right' })

    doc.end()
    await streamDone
  } catch (err) {
    console.error('farmer-payouts-pdf error', err)
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to generate PDF' })
    }
  }
}
