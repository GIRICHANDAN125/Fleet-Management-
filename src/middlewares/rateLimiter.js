const AppError = require("../utils/AppError");

function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  maxRequests = 10,
  message = "Too many requests from this IP. Please try again later.",
} = {}) {
  const hits = new Map();

  const middleware = (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.headers["x-forwarded-for"] || "unknown";
    const entry = hits.get(key);

    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.set("Retry-After", String(retryAfterSec));
      return next(new AppError(message, 429));
    }

    entry.count += 1;
    return next();
  };

  middleware.reset = () => hits.clear();
  return middleware;
}

module.exports = {
  createRateLimiter,
};
