// lib/revenue.js

/**
 * Compute per-goat split for a given price and revenueConfig.
 *
 * revenueConfig shape:
 * {
 *   county:   { type: 'percent' | 'flat', value: Number },
 *   platform: { type: 'percent' | 'flat', value: Number }
 * }
 */
export function computePerGoatSplit(price, revenueConfig) {
  const gross = Number(price) || 0

  // If no config, everything goes to farmer
  if (!revenueConfig) {
    return { gross, county: 0, platform: 0, farmerNet: gross }
  }

  const { county = {}, platform = {} } = revenueConfig

  const countyFee =
    county.type === 'percent'
      ? ((county.value || 0) * gross) / 100
      : county.value || 0

  const platformFee =
    platform.type === 'percent'
      ? ((platform.value || 0) * gross) / 100
      : platform.value || 0

  const farmerNet = Math.max(gross - countyFee - platformFee, 0)

  return {
    gross,
    county: Math.round(countyFee),
    platform: Math.round(platformFee),
    farmerNet: Math.round(farmerNet),
  }
}

/**
 * Compute split for a whole lot (product) within an auction.
 *
 * product: expects { price, quantity }
 * auction: expects { revenueConfig }
 */
export function computeLotSplit(product, auction) {
  const qty = Number(product?.quantity || 0)
  const perGoat = computePerGoatSplit(
    product?.price,
    auction?.revenueConfig
  )

  return {
    perGoat,
    totals: {
      gross: perGoat.gross * qty,
      county: perGoat.county * qty,
      platform: perGoat.platform * qty,
      farmerNet: perGoat.farmerNet * qty,
    },
  }
}
