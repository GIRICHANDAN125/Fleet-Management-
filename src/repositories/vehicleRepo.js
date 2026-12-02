const { getDb } = require("../config/database");

const VEHICLE_COLUMNS = [
  "v.id",
  "v.registration_number",
  "v.name",
  "v.manufacturer",
  "v.model",
  "v.vehicle_type",
  "v.manufacturing_year",
  "v.fuel_type",
  "v.capacity",
  "v.current_odometer_km",
  "v.status",
  "v.last_service_date",
  "v.next_service_date",
  "v.assigned_driver_id",
  "v.created_at",
  "v.updated_at",
  "d.name as driver_name",
  "d.phone as driver_phone",
  "d.status as driver_status",
];

function mapVehicle(row) {
  if (!row) return null;
  return {
    id: row.id,
    registrationNumber: row.registration_number,
    name: row.name,
    manufacturer: row.manufacturer,
    model: row.model,
    vehicleType: row.vehicle_type,
    manufacturingYear: Number(row.manufacturing_year),
    fuelType: row.fuel_type,
    capacity: row.capacity,
    currentOdometerKm: Number(row.current_odometer_km || 0),
    status: row.status,
    lastServiceDate: row.last_service_date || null,
    nextServiceDate: row.next_service_date || null,
    assignedDriverId: row.assigned_driver_id || null,
    assignedDriver: row.assigned_driver_id
      ? {
          id: row.assigned_driver_id,
          name: row.driver_name,
          phone: row.driver_phone,
          status: row.driver_status,
        }
      : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDbFields(data) {
  const fields = {};
  if (data.registrationNumber !== undefined)
    fields.registration_number = data.registrationNumber.trim().toUpperCase();
  if (data.name !== undefined) fields.name = data.name.trim();
  if (data.manufacturer !== undefined) fields.manufacturer = data.manufacturer.trim();
  if (data.model !== undefined) fields.model = data.model.trim();
  if (data.vehicleType !== undefined) fields.vehicle_type = data.vehicleType;
  if (data.manufacturingYear !== undefined)
    fields.manufacturing_year = Number(data.manufacturingYear);
  if (data.fuelType !== undefined) fields.fuel_type = data.fuelType;
  if (data.capacity !== undefined) fields.capacity = data.capacity.trim();
  if (data.currentOdometerKm !== undefined)
    fields.current_odometer_km = Number(data.currentOdometerKm);
  if (data.status !== undefined) fields.status = data.status;
  if (data.lastServiceDate !== undefined)
    fields.last_service_date = data.lastServiceDate || null;
  if (data.nextServiceDate !== undefined)
    fields.next_service_date = data.nextServiceDate || null;
  if (data.assignedDriverId !== undefined)
    fields.assigned_driver_id = data.assignedDriverId || null;
  return fields;
}

async function findAll(filters = {}, db = getDb()) {
  const { search, status, vehicleType, page = 1, limit = 50 } = filters;

  const baseQuery = db("vehicles as v").leftJoin(
    "drivers as d",
    "v.assigned_driver_id",
    "d.id"
  );

  if (status) {
    baseQuery.where("v.status", status);
  }
  if (vehicleType) {
    baseQuery.where("v.vehicle_type", vehicleType);
  }
  if (search) {
    const term = `%${search.trim().toLowerCase()}%`;
    baseQuery.where((qb) => {
      qb.whereRaw("LOWER(v.registration_number) LIKE ?", [term])
        .orWhereRaw("LOWER(v.name) LIKE ?", [term])
        .orWhereRaw("LOWER(v.manufacturer) LIKE ?", [term])
        .orWhereRaw("LOWER(v.model) LIKE ?", [term]);
    });
  }

  const [{ count }] = await baseQuery.clone().count("v.id as count");
  const total = Number(count);
  const safeLimit = Math.min(Math.max(1, Number(limit)), 100);
  const safePage = Math.max(1, Number(page));
  const offset = (safePage - 1) * safeLimit;

  const rows = await baseQuery
    .select(VEHICLE_COLUMNS)
    .orderBy("v.id", "desc")
    .limit(safeLimit)
    .offset(offset);

  return {
    items: rows.map(mapVehicle),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

async function findById(id, db = getDb()) {
  const row = await db("vehicles as v")
    .leftJoin("drivers as d", "v.assigned_driver_id", "d.id")
    .select(VEHICLE_COLUMNS)
    .where("v.id", id)
    .first();
  return mapVehicle(row);
}

async function findByRegistration(registrationNumber, excludeId = null, db = getDb()) {
  const query = db("vehicles")
    .whereRaw("UPPER(registration_number) = ?", [
      registrationNumber.trim().toUpperCase(),
    ]);
  if (excludeId) {
    query.whereNot("id", excludeId);
  }
  const row = await query.first();
  return row ? mapVehicle(row) : null;
}

async function create(data, db = getDb()) {
  const payload = toDbFields(data);
  const [inserted] = await db("vehicles").insert(payload).returning("id");
  const id = typeof inserted === "object" ? inserted.id : inserted;
  return findById(id, db);
}

async function update(id, data, db = getDb()) {
  const payload = {
    ...toDbFields(data),
    updated_at: new Date().toISOString(),
  };
  await db("vehicles").where({ id }).update(payload);
  return findById(id, db);
}

async function remove(id, db = getDb()) {
  return db("vehicles").where({ id }).del();
}

async function countLinkedTrips(id, db = getDb()) {
  const [{ count }] = await db("trips").where({ vehicle_id: id }).count("id as count");
  return Number(count);
}

module.exports = {
  findAll,
  findById,
  findByRegistration,
  create,
  update,
  remove,
  countLinkedTrips,
};
