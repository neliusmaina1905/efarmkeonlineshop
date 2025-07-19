// lib/getNearestHub.js

// Transport schedule from your doc
const COUNTY_DATA = {
  // Samburu cluster
  Samburu:       { hops: 0,  minGoats: 1,  cost: 300   },
  Marsabit:      { hops: 1,  minGoats: 25, cost: 7500  },
  Turkana:       { hops: 1,  minGoats: 25, cost: 7500  },
  Isiolo:        { hops: 1,  minGoats: 25, cost: 7500  },
  Garissa:       { hops: 2,  minGoats: 25, cost: 7500  },
  Wajir:         { hops: 3,  minGoats: 25, cost: 7500  },
  Mandera:       { hops: 4,  minGoats: 25, cost: 40000 },

  // Baringo cluster
  Baringo:       { hops: 0,  minGoats: 1,  cost: 300   },
  'West Pokot':  { hops: 1,  minGoats: 25, cost: 7500  },
  'Elgeyo Marakwet': { hops:1,minGoats:25, cost:7500  },
  Laikipia:      { hops: 1,  minGoats: 25, cost: 7500  },
  Nakuru:        { hops: 2,  minGoats: 25, cost: 7500  },
  'Trans-Nzoia': { hops: 2,  minGoats: 25, cost: 7500  },
  'Uasin Gishu': { hops: 3,  minGoats: 25, cost: 7500  },
  Nandi:         { hops: 4,  minGoats: 25, cost: 40000 },
  Kericho:       { hops: 5,  minGoats: 25, cost: 40000 },
  Bomet:         { hops: 6,  minGoats: 25, cost: 40000 },
  Kisumu:        { hops: 7,  minGoats: 25, cost: 40000 },
  Siaya:         { hops: 8,  minGoats: 25, cost: 40000 },
  'Homa Bay':    { hops: 9,  minGoats: 25, cost: 40000 },
  Kisii:         { hops:10,  minGoats: 25, cost: 40000 },
  Nyamira:       { hops:11,  minGoats: 25, cost: 40000 },
  Migori:        { hops:12,  minGoats: 25, cost: 40000 },

  // Nairobi cluster
  Nairobi:       { hops: 0,  minGoats: 1,  cost: 300   },
  Machakos:      { hops: 1,  minGoats: 25, cost: 7500  },
  Kiambu:        { hops: 1,  minGoats: 25, cost: 7500  },
  "Murang’a":    { hops: 2,  minGoats: 25, cost: 7500  },
  Kajiado:       { hops: 2,  minGoats: 25, cost: 7500  },
  Makueni:       { hops: 2,  minGoats: 25, cost: 7500  },
  'Tharaka Nithi':{hops:2,  minGoats: 25, cost: 7500  },
  Nyandarua:     { hops: 3,  minGoats: 25, cost: 7500  },
  Embu:          { hops: 3,  minGoats: 25, cost: 7500  },
  Meru:          { hops: 3,  minGoats: 25, cost: 7500  },
  Kirinyaga:     { hops: 3,  minGoats: 25, cost: 7500  },
  Kitui:         { hops: 3,  minGoats: 25, cost: 7500  },
  'Taita Taveta':{ hops:3,  minGoats: 25, cost: 7500  },
  Nyeri:         { hops: 4,  minGoats: 25, cost: 40000 },
  'Tana River':  { hops: 4,  minGoats: 25, cost: 40000 },
  Kwale:         { hops: 4,  minGoats: 25, cost: 40000 },
  Kilifi:        { hops: 5,  minGoats: 25, cost: 40000 },
  Lamu:          { hops: 5,  minGoats: 25, cost: 40000 },
}

export default function getNearestHub(countyName) {
  const info = COUNTY_DATA[countyName]
  if (!info) {
    return { county: null, hops: Infinity, minGoats: 1, cost: 0 }
  }
  return { county: countyName, ...info }
}

export function minGoatsByHops(hops) {
  return hops === 0 ? 1 : 25
}
export function transportCostByHops(hops) {
  if (hops === 0) return 300
  if (hops >= 1 && hops <= 3) return 7500
  return 40000
}
