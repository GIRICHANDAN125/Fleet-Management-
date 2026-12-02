const jwt = require("jsonwebtoken");
const env = require("../config/env");
const userRepo = require("../repositories/userRepo");
const AppError = require("../utils/AppError");

function extractBearerToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
}

async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new AppError("Authentication required", 401));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwtSecret);
    } catch {
      return next(new AppError("Invalid or expired session token", 401));
    }

    const user = await userRepo.findSafeById(decoded.sub);
    if (!user) {
      return next(new AppError("Authenticated user no longer exists", 401));
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

async function optionalAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      req.user = null;
      return next();
    }
    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await userRepo.findSafeById(decoded.sub);
    req.user = user || null;
    return next();
  } catch {
    req.user = null;
    return next();
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError("Authentication required", 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError("You do not have permission to access this resource", 403)
      );
    }
    return next();
  };
}

module.exports = {
  requireAuth,
  optionalAuth,
  requireRole,
};
