const { getDb } = require("../config/database");
const { seedFleetData, seedDemoUsers } = require("../db/seeds/01_fleet_seed");
const logger = require("../utils/logger");

async function ensureDatabaseReady({ autoMigrate = true, autoSeedIfEmpty = true } = {}) {
  const db = getDb();
  if (autoMigrate) {
    await db.migrate.latest();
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
