// lib/getNearestHub.js

// Haversine formula
function toRad(v) { return (v * Math.PI) / 180 }
function distanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat/2)**2
           + Math.cos(toRad(lat1))*Math.cos(toRad(lat2))
           * Math.sin(dLon/2)**2
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a)))
}

const HUBS = {
  Nairobi:  { lat: -1.286389, lon: 36.817223 },
  Laikipia: { lat:  0.349996, lon: 36.787440 },
  Baringo:  { lat:  0.500000, lon: 35.950000 },
}

// per-hub regular max
export const MAX_BY_HUB = {
  Nairobi:  1,
  Laikipia: 5,
  Baringo:  3,
}

export default function getNearestHub() {
  if (typeof window === 'undefined' || !navigator.geolocation) {
    return Promise.resolve({ hub: null, distKm: Infinity })
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const { latitude: lat, longitude: lon } = coords
        let bestHub = null, bestDist = Infinity
        for (const [hub, {lat: hLat, lon: hLon}] of Object.entries(HUBS)) {
          const d = distanceKm(lat, lon, hLat, hLon)
          if (d < bestDist) {
            bestDist = d
            bestHub = hub
          }
        }
        resolve({ hub: bestHub, distKm: bestDist })
      },
      reject,
      { timeout: 10000 }
    )
  })
}
