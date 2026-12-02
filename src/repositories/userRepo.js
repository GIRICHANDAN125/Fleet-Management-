const { getDb } = require("../config/database");

function mapSafeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

async function findByEmail(email, db = getDb()) {
  return db("users")
    .whereRaw("LOWER(email) = ?", [email.trim().toLowerCase()])
    .first();
}

async function findSafeById(id, db = getDb()) {
  const row = await db("users")
    .select("id", "name", "email", "role", "created_at")
    .where({ id })
    .first();
  return mapSafeUser(row);
}

async function create({ name, email, passwordHash, role = "operator" }, db = getDb()) {
  const [inserted] = await db("users")
    .insert({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password_hash: passwordHash,
      role,
    })
    .returning("id");
  const id = typeof inserted === "object" ? inserted.id : inserted;
  return findSafeById(id, db);
}

module.exports = {
  mapSafeUser,
  findByEmail,
  findSafeById,
  create,
};
