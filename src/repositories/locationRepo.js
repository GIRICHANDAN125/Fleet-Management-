const { getDb } = require("../config/database");

function mapLocation(row) {
  if (!row) return null;
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    tripId: row.trip_id || null,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    speedKmh: Number(row.speed_kmh || 0),
    heading: Number(row.heading || 0),
    isSimulated: Boolean(row.is_simulated),
    progressPct: Number(row.progress_pct || 0),
    recordedAt: row.recorded_at,
  };
}

async function getLatestForAllVehicles(db = getDb()) {
  // Portable SQL across SQLite & PostgreSQL: fetch latest row per vehicle
  const rows = await db("vehicle_locations as vl")
    .join(
      db("vehicle_locations")
        .select("vehicle_id")
        .max("id as max_id")
        .groupBy("vehicle_id")
        .as("latest"),
      function joinLatest() {
        this.on("vl.id", "=", "latest.max_id");
      }
    )
    .select("vl.*");

  return rows.map(mapLocation);
}

async function getLatestByVehicle(vehicleId, db = getDb()) {
  const row = await db("vehicle_locations")
    .where({ vehicle_id: Number(vehicleId) })
    .orderBy("id", "desc")
    .first();
  return mapLocation(row);
}

async function getHistoryByVehicle(vehicleId, limit = 100, db = getDb()) {
  const rows = await db("vehicle_locations")
    .where({ vehicle_id: Number(vehicleId) })
    .orderBy("id", "desc")
    .limit(Math.min(limit, 500));
  return rows.reverse().map(mapLocation);
}

async function recordLocation(payload, db = getDb()) {
  const [inserted] = await db("vehicle_locations")
    .insert({
      vehicle_id: payload.vehicleId,
      trip_id: payload.tripId || null,
      latitude: payload.latitude,
      longitude: payload.longitude,
      speed_kmh: payload.speedKmh ?? 0,
      heading: payload.heading ?? 0,
      is_simulated: payload.isSimulated !== undefined ? payload.isSimulated : true,
      progress_pct: payload.progressPct ?? 0,
      recorded_at: payload.recordedAt || new Date().toISOString(),
    })
    .returning("id");
  const id = typeof inserted === "object" ? inserted.id : inserted;
  const row = await db("vehicle_locations").where({ id }).first();
  return mapLocation(row);
}

module.exports = {
  getLatestForAllVehicles,
  getLatestByVehicle,
  getHistoryByVehicle,
  recordLocation,
};
