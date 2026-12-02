const logger = require("../utils/logger");
const env = require("../config/env");

function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal server error";
  const details = err.details || null;

  // Map SQLite / PostgreSQL constraint errors cleanly
  if (err.code === "SQLITE_CONSTRAINT_UNIQUE" || err.code === "23505") {
    statusCode = 409;
    message = "A record with that unique value already exists.";
  } else if (err.code === "SQLITE_CONSTRAINT_FOREIGNKEY" || err.code === "23503") {
    statusCode = 409;
    message = "Operation conflicts with related records.";
  }

  if (statusCode >= 500) {
    logger.error(message, {
      path: req.originalUrl,
      method: req.method,
      stack: env.nodeEnv === "development" ? err.stack : undefined,
    });
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(details ? { details } : {}),
  });
}

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
}

module.exports = {
  errorHandler,
  notFoundHandler,
};
