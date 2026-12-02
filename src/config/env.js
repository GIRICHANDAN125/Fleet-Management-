const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

if ((process.env.NODE_ENV || "development") !== "test") {
  for (const envFile of [".env.local", ".env"]) {
    const envPath = path.resolve(process.cwd(), envFile);
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, quiet: true });
    }
  }
}

function parseBoolean(val, fallback) {
  if (val === undefined || val === "") return fallback;
  return String(val).toLowerCase() === "true";
}

function parseOrigins(raw) {
  const defaults = [
    "http://localhost:5173",
    "http://localhost:4173",
    "https://fleet-frontend-8se3.vercel.app",
  ];
  if (!raw) return defaults;
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const databaseUrl = process.env.DATABASE_URL || "";
const databaseUrlUnpooled = process.env.DATABASE_URL_UNPOOLED || "";
const inferredClient =
  process.env.DB_CLIENT ||
  ((databaseUrl || databaseUrlUnpooled).startsWith("postgres")
    ? "pg"
    : "better-sqlite3");

const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 5001),
  dbClient: inferredClient === "sqlite3" ? "better-sqlite3" : inferredClient,
  databaseUrl,
  databaseUrlUnpooled,
  sqlitePath:
    process.env.SQLITE_PATH ||
    path.resolve(process.cwd(), "data", "fleet.sqlite"),
  autoMigrate: parseBoolean(process.env.AUTO_MIGRATE, true),
  autoSeedIfEmpty: parseBoolean(process.env.AUTO_SEED_IF_EMPTY, true),
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  simulationIntervalMs: Math.max(
    1000,
    Number(process.env.SIMULATION_INTERVAL_MS || 3000)
  ),
  simulationAutoStart: parseBoolean(process.env.SIMULATION_AUTO_START, true),
  allowDemoReset: parseBoolean(
    process.env.ALLOW_DEMO_RESET,
    (process.env.NODE_ENV || "development") !== "production"
  ),
  jwtSecret:
    process.env.JWT_SECRET ||
    ((process.env.NODE_ENV || "development") === "production"
      ? ""
      : "dev-fleet-jwt-secret-change-in-production"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
};

if (env.nodeEnv === "production" && !env.jwtSecret) {
  throw new Error("JWT_SECRET environment variable must be set in production");
}

module.exports = env;
