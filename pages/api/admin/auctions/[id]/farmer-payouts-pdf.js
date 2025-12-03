// pages/api/admin/auctions/[id]/farmer-payouts-pdf.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import { computePerGoatSplit } from '../../../../../lib/revenue'
import PDFDocument from 'pdfkit'
import path from 'path'
import { promisify } from 'util'
import stream from 'stream'

const pipeline = promisify(stream.pipeline)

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

    // totals
    const totals = rows.reduce(
      (acc, r) => {
        acc.goats += r.goats
        acc.gross += r.gross
        acc.county += r.county
        acc.platform += r.platform
        acc.farmerNet += r.farmerNet
        return acc
      },
      { goats: 0, gross: 0, county: 0, platform: 0, farmerNet: 0 }
    )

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

    // stream PDF to response
    await pipeline(doc, res)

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

    const tableTop = doc.y + 10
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

    doc.fontSize(9).font('Helvetica-Bold')
    doc.text('#', col.idx, tableTop)
    doc.text('Name', col.name, tableTop)
    doc.text('Phone', col.phone, tableTop)
    doc.text('Constituency', col.consti, tableTop)
    doc.text('Ward', col.ward, tableTop)
    doc.text('Goats', col.goats, tableTop, { width: 40, align: 'right' })
    doc.text('Gross', col.gross, tableTop, { width: 50, align: 'right' })
    doc.text('County', col.county, tableTop, { width: 50, align: 'right' })
    doc.text('Platform', col.platform, tableTop, { width: 55, align: 'right' })
    doc.text('Farmer Net', col.farmer, tableTop, { width: 70, align: 'right' })

    let y = tableTop + 16
    doc.font('Helvetica')

    const format = n => (n || 0).toLocaleString('en-KE')

    rows.forEach(r => {
      if (y > 770) {
        doc.addPage()
        y = 60
      }
      doc.text(r.index, col.idx, y)
      doc.text(r.farmerName, col.name, y, { width: 120 })
      doc.text(r.phone, col.phone, y, { width: 90 })
      doc.text(r.constituency, col.consti, y, { width: 70 })
      doc.text(r.ward, col.ward, y, { width: 50 })
      doc.text(r.goats, col.goats, y, { width: 40, align: 'right' })
      doc.text(format(r.gross), col.gross, y, { width: 50, align: 'right' })
      doc.text(format(r.county), col.county, y, { width: 50, align: 'right' })
      doc.text(format(r.platform), col.platform, y, {
        width: 55,
        align: 'right',
      })
      doc.text(format(r.farmerNet), col.farmer, y, {
        width: 70,
        align: 'right',
      })
      y += 16
    })

    // totals row
    if (y > 770) {
      doc.addPage()
      y = 60
    }

    doc.moveTo(50, y + 2).lineTo(545, y + 2).stroke()

    doc.font('Helvetica-Bold')
    doc.text('Totals', col.name, y + 6)
    doc.text(totals.goats, col.goats, y + 6, { width: 40, align: 'right' })
    doc.text(format(totals.gross), col.gross, y + 6, {
      width: 50,
      align: 'right',
    })
    doc.text(format(totals.county), col.county, y + 6, {
      width: 50,
      align: 'right',
    })
    doc.text(format(totals.platform), col.platform, y + 6, {
      width: 55,
      align: 'right',
    })
    doc.text(format(totals.farmerNet), col.farmer, y + 6, {
      width: 70,
      align: 'right',
    })

    doc.end()
  } catch (err) {
    console.error('farmer-payouts-pdf error', err)
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to generate PDF' })
    }
  }
}
