const env = require("./env");

function corsOriginValidator(origin, callback) {
  if (!origin) return callback(null, true);
  if (
    env.corsOrigins.includes("*") ||
    env.corsOrigins.includes(origin) ||
    /^https:\/\/fleet-frontend.*\.vercel\.app$/.test(origin)
  ) {
    return callback(null, true);
  }
  return callback(new Error(`Origin ${origin} not allowed by CORS`));
}

module.exports = {
  corsOriginValidator,
};
