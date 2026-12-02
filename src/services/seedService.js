const knex = require("knex");
const env = require("../config/env");
const { buildKnexConfig, getDb } = require("../config/database");
const { seedFleetData, seedDemoUsers } = require("../db/seeds/01_fleet_seed");
const logger = require("../utils/logger");

async function runLatestMigrations(db) {
  if (
    env.dbClient === "pg" &&
    env.databaseUrlUnpooled &&
    env.databaseUrlUnpooled !== env.databaseUrl
  ) {
    const migrationDb = knex(
      buildKnexConfig({ connectionString: env.databaseUrlUnpooled })
    );
    try {
      await migrationDb.migrate.latest();
    } finally {
      await migrationDb.destroy();
    }
    return;
  }

  await db.migrate.latest();
}

async function ensureDatabaseReady({ autoMigrate = true, autoSeedIfEmpty = true } = {}) {
  const db = getDb();
  if (autoMigrate) {
    await runLatestMigrations(db);
    logger.info("Database migrations verified");
  }

  if (autoSeedIfEmpty) {
    const [{ count }] = await db("vehicles").count("id as count");
    if (Number(count) === 0) {
      await seedFleetData(db);
      logger.info("Seeded initial demonstration fleet data");
    } else {
      await seedDemoUsers(db);
    }
  }
}

async function resetDemoDatabase() {
  const db = getDb();
  await seedFleetData(db);
  logger.info("Reset demonstration database to initial seeded state");
  return { reset: true, timestamp: new Date().toISOString() };
}

module.exports = {
  ensureDatabaseReady,
  resetDemoDatabase,
};
