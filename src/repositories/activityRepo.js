const { getDb } = require("../config/database");

async function logActivity({ entityType, entityId = null, action, summary }, db = getDb()) {
  const [inserted] = await db("activity_logs")
    .insert({
      entity_type: entityType,
      entity_id: entityId,
      action,
      summary: summary.slice(0, 255),
      created_at: new Date().toISOString(),
    })
    .returning("id");
  return typeof inserted === "object" ? inserted.id : inserted;
}

async function getRecent(limit = 15, db = getDb(), { excludeTypes = [] } = {}) {
  const query = db("activity_logs")
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .limit(Math.min(limit, 50));

  if (excludeTypes.length > 0) {
    query.whereNotIn("entity_type", excludeTypes);
  }

  const rows = await query;

  return rows.map((r) => ({
    id: r.id,
    entityType: r.entity_type,
    entityId: r.entity_id,
    action: r.action,
    summary: r.summary,
    createdAt: r.created_at,
  }));
}

module.exports = {
  logActivity,
  getRecent,
};
