const { getDb } = require("../config/database");

const INQUIRY_COLUMNS = [
  "i.id",
  "i.full_name",
  "i.work_email",
  "i.company",
  "i.phone",
  "i.interest",
  "i.message",
  "i.status",
  "i.reviewed_by_user_id",
  "i.reviewed_at",
  "i.created_at",
  "i.updated_at",
  "u.name as reviewer_name",
  "u.email as reviewer_email",
];

function mapInquiry(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    workEmail: row.work_email,
    company: row.company || null,
    phone: row.phone || null,
    interest: row.interest,
    message: row.message || null,
    status: row.status,
    reviewedBy: row.reviewed_by_user_id
      ? {
          id: row.reviewed_by_user_id,
          name: row.reviewer_name,
          email: row.reviewer_email,
        }
      : null,
    reviewedAt: row.reviewed_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function create(data, db = getDb()) {
  const [inserted] = await db("inquiries")
    .insert({
      full_name: data.fullName,
      work_email: data.workEmail,
      company: data.company || null,
      phone: data.phone || null,
      interest: data.interest,
      message: data.message || null,
      status: "Pending",
    })
    .returning("id");
  const id = typeof inserted === "object" ? inserted.id : inserted;
  return findById(id, db);
}

async function findById(id, db = getDb()) {
  const row = await db("inquiries as i")
    .leftJoin("users as u", "i.reviewed_by_user_id", "u.id")
    .select(INQUIRY_COLUMNS)
    .where("i.id", id)
    .first();
  return mapInquiry(row);
}

async function findAll({ status, page = 1, limit = 25 } = {}, db = getDb()) {
  const baseQuery = db("inquiries as i").leftJoin(
    "users as u",
    "i.reviewed_by_user_id",
    "u.id"
  );

  if (status) {
    baseQuery.where("i.status", status);
  }

  const [{ count }] = await baseQuery.clone().count("i.id as count");
  const total = Number(count);
  const safeLimit = Math.min(Math.max(1, Number(limit)), 100);
  const safePage = Math.max(1, Number(page));
  const offset = (safePage - 1) * safeLimit;

  const rows = await baseQuery
    .select(INQUIRY_COLUMNS)
    .orderBy("i.created_at", "desc")
    .orderBy("i.id", "desc")
    .limit(safeLimit)
    .offset(offset);

  return {
    items: rows.map(mapInquiry),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

async function updateStatus(id, { status, reviewedByUserId }, db = getDb()) {
  await db("inquiries")
    .where({ id })
    .update({
      status,
      reviewed_by_user_id: reviewedByUserId,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  return findById(id, db);
}

module.exports = {
  create,
  findById,
  findAll,
  updateStatus,
};
