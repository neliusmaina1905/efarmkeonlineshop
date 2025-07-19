// lib/getNearestHub.js

// — Haversine formula to compute distance in km between two coords —
function toRad(v) { return (v * Math.PI) / 180 }
function distanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// 1) Geographic hubs with coords
const HUBS = {
  Nairobi:  { lat: -1.286389, lon: 36.817223 },
  Laikipia: { lat:  0.349996, lon: 36.787440 },
  Baringo:  { lat:  0.500000, lon: 35.950000 },
}

// 2) Pre‑computed “border‑hop” distances for each hub’s own county
//    (you’d fill this in from your clusters spreadsheet)
const HOPS_BY_HUB = {
  Nairobi: 0,
  Laikipia: 1,
  Baringo: 1,
  // …and so on if you support more hubs/counties…
}

/**
 * Returns the nearest hub name *and* its border‑hop distance.
 */
export default async function getNearestHub() {
  if (
    typeof window === 'undefined' ||
    !navigator.geolocation
  ) {
    return { hub: null, hops: Infinity }
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const { latitude: lat, longitude: lon } = coords

        // find geographically closest
        let bestHub = null, bestDist = Infinity
        for (const [hub, {lat: hLat, lon: hLon}] of Object.entries(HUBS)) {
          const d = distanceKm(lat, lon, hLat, hLon)
          if (d < bestDist) {
            bestDist = d
            bestHub = hub
          }
        }

        // look up that hub’s “hops” (fall back to Infinity if missing)
        const hops = HOPS_BY_HUB[bestHub] ?? Infinity
        resolve({ hub: bestHub, hops })
      },
      reject,
      { timeout: 10_000 }
    )
  })
}

/**
 * Given a border‑hop count, returns the minimum goats required.
 *
 * 0 → 1 goat
 * 1–3 → 25 goats
 * >3 → 25 goats
 */
export function minGoatsByHops(hops) {
  if (hops === 0) return 1
  // both 1–3 and >3 map to 25
  return 25
}
