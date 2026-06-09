#!/usr/bin/env bash
set -euo pipefail

# Reference solution for the auction payout ledger drift task.
#
# It updates only the admin farmer-payout endpoint so that the payout report is
# reconstructed from the prepared payout ledger captured on the auction
# (auction.farmers) instead of from the mutable sale-side Product collection.
# Every other behaviour (guards, response shape, revenue split, default split,
# non-negative clamp) is preserved.

cd_repo() {
  if [ -d /app/efarmerke ]; then
    cd /app/efarmerke
  elif [ -d /testbed ]; then
    cd /testbed
  elif [ -d /app ]; then
    cd /app
  else
    cd "$(pwd)"
  fi
}

cd_repo

python3 - <<'PY'
from pathlib import Path

target = Path("pages/api/admin/auctions/[id]/farmer-payouts.js")

new_source = '''// pages/api/admin/auctions/[id]/farmer-payouts.js
import dbConnect from '../../../../../lib/mongodb'
import Auction from '../../../../../models/Auction'
import mongoose from 'mongoose'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../../../auth/[...nextauth]'
import { computeLotSplit } from '../../../../../lib/revenue'

// Prepared payout entries may come from several generations of the auction
// preparation flow, so the recorded quantity / per-goat value can live under
// different field names. The first supported field that is actually present
// (including an explicit 0) is the recorded value; we must not skip a present
// 0 and fall through to a later alias.
const QUANTITY_FIELDS = ['goatsSupplied', 'goatCount', 'count', 'quantity']
const PER_GOAT_VALUE_FIELDS = ['pricePerGoat', 'payoutPerGoat', 'amountPerGoat', 'unitPrice']

function readNumberField(entry, fields) {
  for (const field of fields) {
    const value = entry[field]
    if (value !== undefined && value !== null) {
      return Number(value) || 0
    }
  }
  return 0
}

export default async function handler(req, res) {
  const { id } = req.query

  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res
      .status(405)
      .json({ error: `Method ${req.method} Not Allowed` })
  }

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid auction id' })
  }

  // \u2705 only admin / subadmin
  const session = await getServerSession(req, res, authOptions)
  const role = session?.user?.role || 'guest'
  if (!['admin', 'subadmin'].includes(role)) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  await dbConnect()

  const auction = await Auction.findById(id).lean()
  if (!auction) {
    return res.status(404).json({ error: 'Auction not found' })
  }

  // The payout report describes the prepared payout ledger captured on the
  // auction when it was prepared. Mutable sale-side product records are not the
  // source of truth here: later sale records may be missing, duplicated, stale,
  // unrelated, or edited after preparation. Each prepared entry stays its own
  // payout row, even if name / phone / constituency / ward overlap.
  const preparedEntries = Array.isArray(auction.farmers) ? auction.farmers : []

  const grandTotals = {
    gross: 0,
    county: 0,
    platform: 0,
    farmerNet: 0,
    goats: 0,
  }

  const summary = preparedEntries.map((entry) => {
    const farmer = entry || {}

    const qty = readNumberField(farmer, QUANTITY_FIELDS)
    const perGoatValue = readNumberField(farmer, PER_GOAT_VALUE_FIELDS)

    const { totals } = computeLotSplit(
      { price: perGoatValue, quantity: qty },
      auction
    )

    grandTotals.goats += qty
    grandTotals.gross += totals.gross
    grandTotals.county += totals.county
    grandTotals.platform += totals.platform
    grandTotals.farmerNet += totals.farmerNet

    return {
      farmerName: farmer.name || 'Unknown farmer',
      phone: farmer.phone || '',
      constituency: farmer.constituency || '',
      ward: farmer.ward || '',
      totalGoats: qty,
      gross: Math.round(totals.gross),
      county: Math.round(totals.county),
      platform: Math.round(totals.platform),
      farmerNet: Math.round(totals.farmerNet),
    }
  })

  return res.status(200).json({
    auctionId: auction._id.toString(),
    auctionTitle: auction.title,
    revenueConfig: auction.revenueConfig || null,
    summary,
    grandTotals: {
      goats: grandTotals.goats,
      gross: Math.round(grandTotals.gross),
      county: Math.round(grandTotals.county),
      platform: Math.round(grandTotals.platform),
      farmerNet: Math.round(grandTotals.farmerNet),
    },
  })
}
'''

target.write_text(new_source, encoding="utf-8")
print("patched", target)
PY
