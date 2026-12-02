const { getDb } = require("../config/database");

function mapDriver(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email || null,
    licenseNumber: row.license_number,
    licenseExpiry: row.license_expiry,
    experienceYears: Number(row.experience_years || 0),
    status: row.status,
    assignedVehicle: row.vehicle_id
      ? {
          id: row.vehicle_id,
          registrationNumber: row.vehicle_registration_number,
          name: row.vehicle_name,
          status: row.vehicle_status,
        }
      : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDbFields(data) {
  const fields = {};
  if (data.name !== undefined) fields.name = data.name.trim();
  if (data.phone !== undefined) fields.phone = data.phone.trim();
  if (data.email !== undefined) fields.email = data.email ? data.email.trim() : null;
  if (data.licenseNumber !== undefined)
    fields.license_number = data.licenseNumber.trim().toUpperCase();
  if (data.licenseExpiry !== undefined) fields.license_expiry = data.licenseExpiry;
  if (data.experienceYears !== undefined)
    fields.experience_years = Number(data.experienceYears);
  if (data.status !== undefined) fields.status = data.status;
  return fields;
}

const DRIVER_COLUMNS = [
  "d.id",
  "d.name",
  "d.phone",
  "d.email",
  "d.license_number",
  "d.license_expiry",
  "d.experience_years",
  "d.status",
  "d.created_at",
  "d.updated_at",
  "v.id as vehicle_id",
  "v.registration_number as vehicle_registration_number",
  "v.name as vehicle_name",
  "v.status as vehicle_status",
];

async function findAll(filters = {}, db = getDb()) {
  const { search, status, page = 1, limit = 50 } = filters;

  const baseQuery = db("drivers as d").leftJoin(
    "vehicles as v",
    "v.assigned_driver_id",
    "d.id"
  );

  if (status) {
    baseQuery.where("d.status", status);
  }
  if (search) {
    const term = `%${search.trim().toLowerCase()}%`;
    baseQuery.where((qb) => {
      qb.whereRaw("LOWER(d.name) LIKE ?", [term])
        .orWhereRaw("LOWER(d.phone) LIKE ?", [term])
        .orWhereRaw("LOWER(d.license_number) LIKE ?", [term]);
    });
  }

  const [{ count }] = await baseQuery.clone().count("d.id as count");
  const total = Number(count);
  const safeLimit = Math.min(Math.max(1, Number(limit)), 100);
  const safePage = Math.max(1, Number(page));
  const offset = (safePage - 1) * safeLimit;

  const rows = await baseQuery
    .select(DRIVER_COLUMNS)
    .orderBy("d.id", "desc")
    .limit(safeLimit)
    .offset(offset);

  return {
    items: rows.map(mapDriver),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

async function findById(id, db = getDb()) {
  const row = await db("drivers as d")
    .leftJoin("vehicles as v", "v.assigned_driver_id", "d.id")
    .select(DRIVER_COLUMNS)
    .where("d.id", id)
    .first();
  return mapDriver(row);
}

async function findByLicense(licenseNumber, excludeId = null, db = getDb()) {
  const query = db("drivers").whereRaw("UPPER(license_number) = ?", [
    licenseNumber.trim().toUpperCase(),
  ]);
  if (excludeId) {
    query.whereNot("id", excludeId);
  }
  const row = await query.first();
  return row ? mapDriver(row) : null;
}

async function create(data, db = getDb()) {
  const payload = toDbFields(data);
  const [inserted] = await db("drivers").insert(payload).returning("id");
  const id = typeof inserted === "object" ? inserted.id : inserted;
  return findById(id, db);
}

async function update(id, data, db = getDb()) {
  const payload = {
    ...toDbFields(data),
    updated_at: new Date().toISOString(),
  };
  await db("drivers").where({ id }).update(payload);
  return findById(id, db);
}

async function remove(id, db = getDb()) {
  return db("drivers").where({ id }).del();
}

async function countLinkedTrips(id, db = getDb()) {
  const [{ count }] = await db("trips").where({ driver_id: id }).count("id as count");
  return Number(count);
}

module.exports = {
  findAll,
  findById,
  findByLicense,
  create,
  update,
  remove,
  countLinkedTrips,
};
