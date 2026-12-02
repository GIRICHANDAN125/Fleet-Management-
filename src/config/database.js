const fs = require("fs");
const path = require("path");
const knex = require("knex");
const env = require("./env");

function buildKnexConfig(overrides = {}) {
  const client =
    overrides.client || (overrides.filename ? "better-sqlite3" : env.dbClient);
  const migrationsDir = path.resolve(__dirname, "../db/migrations");
  const seedsDir = path.resolve(__dirname, "../db/seeds");

  if (client === "pg") {
    const connectionString =
      overrides.connectionString || env.databaseUrl || env.databaseUrlUnpooled;
    const useSsl =
      !connectionString.includes("sslmode=disable") &&
      (connectionString.includes("sslmode=") ||
        connectionString.includes("neon.tech") ||
        (env.nodeEnv === "production" &&
          !connectionString.includes("localhost") &&
          !connectionString.includes("127.0.0.1")));

    return {
      client: "pg",
      connection: overrides.connection || {
        connectionString,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
      },
      pool: { min: 1, max: 10 },
      migrations: { directory: migrationsDir, tableName: "knex_migrations" },
      seeds: { directory: seedsDir },
    };
  }

  const filename = overrides.filename || env.sqlitePath;
  if (filename !== ":memory:") {
    fs.mkdirSync(path.dirname(filename), { recursive: true });
  }

  return {
    client: "better-sqlite3",
    connection: { filename },
    useNullAsDefault: true,
    pool: {
      afterCreate: (conn, done) => {
        conn.pragma("foreign_keys = ON");
        done(null, conn);
      },
    },
    migrations: { directory: migrationsDir, tableName: "knex_migrations" },
    seeds: { directory: seedsDir },
  };
}

let dbInstance = null;

function getDb() {
  if (!dbInstance) {
    dbInstance = knex(buildKnexConfig());
  }
  return dbInstance;
}

function setDb(customDb) {
  dbInstance = customDb;
}

async function closeDb() {
  if (dbInstance) {
    await dbInstance.destroy();
    dbInstance = null;
  }
}

module.exports = {
  buildKnexConfig,
  getDb,
  setDb,
  closeDb,
};
