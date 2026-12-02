const { getDb } = require("../config/database");

const MAINTENANCE_COLUMNS = [
  "m.id",
  "m.vehicle_id",
  "m.maintenance_type",
  "m.service_date",
  "m.next_service_date",
  "m.odometer_at_service_km",
  "m.cost",
  "m.vendor",
  "m.status",
  "m.description",
  "m.created_at",
  "m.updated_at",
  "v.registration_number as vehicle_registration_number",
  "v.name as vehicle_name",
  "v.vehicle_type as vehicle_type",
];

function mapMaintenance(row) {
  if (!row) return null;
  const today = new Date().toISOString().slice(0, 10);
  const nextDate = row.next_service_date || null;
  const isOverdue = Boolean(nextDate && nextDate < today);
  const isUpcoming = Boolean(
    nextDate &&
      nextDate >= today &&
      nextDate <= new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );

  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    vehicle: {
      id: row.vehicle_id,
      registrationNumber: row.vehicle_registration_number,
      name: row.vehicle_name,
      vehicleType: row.vehicle_type,
    },
    maintenanceType: row.maintenance_type,
    serviceDate: row.service_date,
    nextServiceDate: nextDate,
    odometerAtServiceKm:
      row.odometer_at_service_km != null ? Number(row.odometer_at_service_km) : null,
    cost: Number(row.cost || 0),
    vendor: row.vendor || "",
    status: row.status,
    description: row.description,
    isOverdue,
    isUpcoming,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDbFields(data) {
  const fields = {};
  if (data.vehicleId !== undefined) fields.vehicle_id = Number(data.vehicleId);
  if (data.maintenanceType !== undefined)
    fields.maintenance_type = data.maintenanceType.trim();
  if (data.serviceDate !== undefined) fields.service_date = data.serviceDate;
  if (data.nextServiceDate !== undefined)
    fields.next_service_date = data.nextServiceDate || null;
  if (data.odometerAtServiceKm !== undefined)
    fields.odometer_at_service_km =
      data.odometerAtServiceKm !== null && data.odometerAtServiceKm !== ""
        ? Number(data.odometerAtServiceKm)
        : null;
  if (data.cost !== undefined) fields.cost = Number(data.cost);
  if (data.vendor !== undefined) fields.vendor = data.vendor ? data.vendor.trim() : null;
  if (data.status !== undefined) fields.status = data.status;
  if (data.description !== undefined) fields.description = data.description.trim();
  return fields;
}

async function findAll(filters = {}, db = getDb()) {
  const { search, status, vehicleId, page = 1, limit = 50 } = filters;

  const baseQuery = db("maintenance_records as m").join(
    "vehicles as v",
    "m.vehicle_id",
    "v.id"
  );

  if (status) baseQuery.where("m.status", status);
  if (vehicleId) baseQuery.where("m.vehicle_id", Number(vehicleId));
  if (search) {
    const term = `%${search.trim().toLowerCase()}%`;
    baseQuery.where((qb) => {
      qb.whereRaw("LOWER(m.maintenance_type) LIKE ?", [term])
        .orWhereRaw("LOWER(m.description) LIKE ?", [term])
        .orWhereRaw("LOWER(COALESCE(m.vendor, '')) LIKE ?", [term])
        .orWhereRaw("LOWER(v.registration_number) LIKE ?", [term])
        .orWhereRaw("LOWER(v.name) LIKE ?", [term]);
    });
  }

  const [{ count }] = await baseQuery.clone().count("m.id as count");
  const total = Number(count);
  const safeLimit = Math.min(Math.max(1, Number(limit)), 100);
  const safePage = Math.max(1, Number(page));
  const offset = (safePage - 1) * safeLimit;

  const rows = await baseQuery
    .select(MAINTENANCE_COLUMNS)
    .orderBy("m.service_date", "desc")
    .orderBy("m.id", "desc")
    .limit(safeLimit)
    .offset(offset);

  return {
    items: rows.map(mapMaintenance),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

async function findById(id, db = getDb()) {
  const row = await db("maintenance_records as m")
    .join("vehicles as v", "m.vehicle_id", "v.id")
    .select(MAINTENANCE_COLUMNS)
    .where("m.id", id)
    .first();
  return mapMaintenance(row);
}

async function create(data, db = getDb()) {
  const [inserted] = await db("maintenance_records")
    .insert(toDbFields(data))
    .returning("id");
  const id = typeof inserted === "object" ? inserted.id : inserted;
  return findById(id, db);
}

async function update(id, data, db = getDb()) {
  await db("maintenance_records")
    .where({ id })
    .update({ ...toDbFields(data), updated_at: new Date().toISOString() });
  return findById(id, db);
}

async function remove(id, db = getDb()) {
  return db("maintenance_records").where({ id }).del();
}

module.exports = {
  findAll,
  findById,
  create,
  update,
  remove,
};
