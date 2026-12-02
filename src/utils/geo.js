const CITY_COORDINATES = {
  hyderabad: [17.385, 78.4867],
  bengaluru: [12.9716, 77.5946],
  bangalore: [12.9716, 77.5946],
  visakhapatnam: [17.6868, 83.2185],
  vizag: [17.6868, 83.2185],
  mumbai: [19.076, 72.8777],
  pune: [18.5204, 73.8567],
  chennai: [13.0827, 80.2707],
  delhi: [28.6139, 77.209],
  "new delhi": [28.6139, 77.209],
  ahmedabad: [23.0225, 72.5714],
  kolkata: [22.5726, 88.3639],
  jaipur: [26.9124, 75.7873],
  surat: [21.1702, 72.8311],
  kochi: [9.9312, 76.2673],
  nagpur: [21.1458, 79.0882],
  vijayawada: [16.5062, 80.648],
  goa: [15.2993, 74.124],
  panaji: [15.4909, 73.8278],
  indore: [22.7196, 75.8577],
  lucknow: [26.8467, 80.9462],
  chandigarh: [30.7333, 76.7794],
  coimbatore: [11.0168, 76.9558],
  bhubaneswar: [20.2961, 85.8245],
  kurnool: [15.8281, 78.0373],
  rajahmundry: [17.0005, 81.804],
  khammam: [17.2473, 80.1514],
};

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function toDeg(rad) {
  return (rad * 180) / Math.PI;
}

function haversineKm(a, b) {
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);

  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;

  return Number((2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))).toFixed(2));
}

function calculateBearing(a, b) {
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const dLon = toRad(b[1] - a[1]);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return Number(((toDeg(Math.atan2(y, x)) + 360) % 360).toFixed(1));
}

function resolvePlaceCoordinates(placeName, fallbackSeed = 0) {
  if (!placeName || typeof placeName !== "string") {
    return [17.385, 78.4867];
  }
  const normalized = placeName.trim().toLowerCase();
  if (CITY_COORDINATES[normalized]) {
    return CITY_COORDINATES[normalized];
  }
  for (const [city, coords] of Object.entries(CITY_COORDINATES)) {
    if (normalized.includes(city)) {
      return coords;
    }
  }
  // Deterministic fallback near central India hub so unknown custom cities still map cleanly
  let hash = fallbackSeed;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) % 10000;
  }
  const lat = 14 + (hash % 1200) / 100;
  const lng = 73 + ((hash * 7) % 1200) / 100;
  return [Number(lat.toFixed(4)), Number(lng.toFixed(4))];
}

function buildRoutePolyline(start, end, steps = 24) {
  const points = [];
  const dLat = end[0] - start[0];
  const dLng = end[1] - start[1];
  // Slight gentle curve offset so multi-segment routes look realistic on the map
  const curveLat = -dLng * 0.06;
  const curveLng = dLat * 0.06;

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const bell = Math.sin(Math.PI * t);
    const lat = start[0] + dLat * t + curveLat * bell;
    const lng = start[1] + dLng * t + curveLng * bell;
    points.push([Number(lat.toFixed(5)), Number(lng.toFixed(5))]);
  }
  return points;
}

function interpolatePolyline(polyline, progressPct) {
  if (!Array.isArray(polyline) || polyline.length === 0) {
    return { lat: 17.385, lng: 78.4867, heading: 0 };
  }
  if (polyline.length === 1) {
    return { lat: polyline[0][0], lng: polyline[0][1], heading: 0 };
  }

  const clamped = Math.max(0, Math.min(100, progressPct));
  const scaled = (clamped / 100) * (polyline.length - 1);
  const idx = Math.min(polyline.length - 2, Math.floor(scaled));
  const frac = scaled - idx;

  const p1 = polyline[idx];
  const p2 = polyline[idx + 1];

  const lat = p1[0] + (p2[0] - p1[0]) * frac;
  const lng = p1[1] + (p2[1] - p1[1]) * frac;
  const heading = calculateBearing(p1, p2);

  return {
    lat: Number(lat.toFixed(5)),
    lng: Number(lng.toFixed(5)),
    heading,
  };
}

module.exports = {
  CITY_COORDINATES,
  haversineKm,
  calculateBearing,
  resolvePlaceCoordinates,
  buildRoutePolyline,
  interpolatePolyline,
};
