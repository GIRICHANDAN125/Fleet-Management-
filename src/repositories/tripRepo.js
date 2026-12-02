const { getDb } = require("../config/database");

const TRIP_COLUMNS = [
  "t.id",
  "t.trip_code",
  "t.vehicle_id",
  "t.driver_id",
  "t.source",
  "t.destination",
  "t.source_lat",
  "t.source_lng",
  "t.dest_lat",
  "t.dest_lng",
  "t.route_polyline",
  "t.scheduled_departure",
  "t.scheduled_arrival",
  "t.actual_departure",
  "t.actual_arrival",
  "t.estimated_distance_km",
  "t.actual_distance_km",
  "t.actual_duration_min",
  "t.status",
  "t.notes",
  "t.created_at",
  "t.updated_at",
  "v.registration_number as vehicle_registration_number",
  "v.name as vehicle_name",
  "v.vehicle_type as vehicle_type",
  "d.name as driver_name",
  "d.phone as driver_phone",
];

function parsePolyline(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function mapTrip(row) {
  if (!row) return null;
  return {
    id: row.id,
    tripCode: row.trip_code,
    vehicleId: row.vehicle_id,
    driverId: row.driver_id,
    vehicle: {
      id: row.vehicle_id,
      registrationNumber: row.vehicle_registration_number,
      name: row.vehicle_name,
      vehicleType: row.vehicle_type,
    },
    driver: {
      id: row.driver_id,
      name: row.driver_name,
      phone: row.driver_phone,
    },
    source: row.source,
    destination: row.destination,
    sourceCoords:
      row.source_lat != null && row.source_lng != null
        ? [Number(row.source_lat), Number(row.source_lng)]
        : null,
    destCoords:
      row.dest_lat != null && row.dest_lng != null
        ? [Number(row.dest_lat), Number(row.dest_lng)]
        : null,
    routePolyline: parsePolyline(row.route_polyline),
    scheduledDeparture: row.scheduled_departure,
    scheduledArrival: row.scheduled_arrival,
    actualDeparture: row.actual_departure || null,
    actualArrival: row.actual_arrival || null,
    estimatedDistanceKm:
      row.estimated_distance_km != null ? Number(row.estimated_distance_km) : null,
    actualDistanceKm:
      row.actual_distance_km != null ? Number(row.actual_distance_km) : null,
    actualDurationMin:
      row.actual_duration_min != null ? Number(row.actual_duration_min) : null,
    status: row.status,
    notes: row.notes || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function findAll(filters = {}, db = getDb()) {
  const {
    search,
    status,
    vehicleId,
    driverId,
    fromDate,
    toDate,
    page = 1,
    limit = 50,
  } = filters;

  const baseQuery = db("trips as t")
    .join("vehicles as v", "t.vehicle_id", "v.id")
    .join("drivers as d", "t.driver_id", "d.id");

  if (status) baseQuery.where("t.status", status);
  if (vehicleId) baseQuery.where("t.vehicle_id", Number(vehicleId));
  if (driverId) baseQuery.where("t.driver_id", Number(driverId));
  if (fromDate) baseQuery.where("t.scheduled_departure", ">=", fromDate);
  if (toDate) baseQuery.where("t.scheduled_departure", "<=", `${toDate}T23:59:59.999Z`);
  if (search) {
    const term = `%${search.trim().toLowerCase()}%`;
    baseQuery.where((qb) => {
      qb.whereRaw("LOWER(t.trip_code) LIKE ?", [term])
        .orWhereRaw("LOWER(t.source) LIKE ?", [term])
        .orWhereRaw("LOWER(t.destination) LIKE ?", [term])
        .orWhereRaw("LOWER(v.registration_number) LIKE ?", [term])
        .orWhereRaw("LOWER(d.name) LIKE ?", [term]);
    });
  }

  const [{ count }] = await baseQuery.clone().count("t.id as count");
  const total = Number(count);
  const safeLimit = Math.min(Math.max(1, Number(limit)), 100);
  const safePage = Math.max(1, Number(page));
  const offset = (safePage - 1) * safeLimit;

  const rows = await baseQuery
    .select(TRIP_COLUMNS)
    .orderBy("t.scheduled_departure", "desc")
    .limit(safeLimit)
    .offset(offset);

  return {
    items: rows.map(mapTrip),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

async function findById(id, db = getDb()) {
  const row = await db("trips as t")
    .join("vehicles as v", "t.vehicle_id", "v.id")
    .join("drivers as d", "t.driver_id", "d.id")
    .select(TRIP_COLUMNS)
    .where("t.id", id)
    .first();
  return mapTrip(row);
}

async function findOverlappingActive({
  vehicleId,
  driverId,
  scheduledDeparture,
  scheduledArrival,
  excludeTripId = null,
}, db = getDb()) {
  const query = db("trips")
    .whereIn("status", ["Scheduled", "In Progress"])
    .andWhere((qb) => {
      qb.where("vehicle_id", vehicleId).orWhere("driver_id", driverId);
    })
    .andWhere("scheduled_departure", "<", scheduledArrival)
    .andWhere("scheduled_arrival", ">", scheduledDeparture);

  if (excludeTripId) {
    query.whereNot("id", excludeTripId);
  }
  return query.first();
}

async function findInProgressByActor({ vehicleId, driverId, excludeTripId = null }, db = getDb()) {
  const query = db("trips")
    .where("status", "In Progress")
    .andWhere((qb) => {
      qb.where("vehicle_id", vehicleId).orWhere("driver_id", driverId);
    });
  if (excludeTripId) {
    query.whereNot("id", excludeTripId);
  }
  return query.first();
}

async function create(payload, db = getDb()) {
  const [inserted] = await db("trips").insert(payload).returning("id");
  const id = typeof inserted === "object" ? inserted.id : inserted;
  return findById(id, db);
}

async function update(id, payload, db = getDb()) {
  await db("trips")
    .where({ id })
    .update({ ...payload, updated_at: new Date().toISOString() });
  return findById(id, db);
}

async function remove(id, db = getDb()) {
  return db("trips").where({ id }).del();
}

module.exports = {
  findAll,
  findById,
  findOverlappingActive,
  findInProgressByActor,
  create,
  update,
  remove,
};
