const env = require("../config/env");

function format(level, message, meta) {
  const ts = new Date().toISOString();
  const extra = meta ? ` ${JSON.stringify(meta)}` : "";
  return `[${ts}] [${level}] ${message}${extra}`;
}

const logger = {
  info(message, meta) {
    if (env.nodeEnv !== "test") {
      console.log(format("INFO", message, meta));
    }
  },
  warn(message, meta) {
    if (env.nodeEnv !== "test") {
      console.warn(format("WARN", message, meta));
    }
  },
  error(message, meta) {
    console.error(format("ERROR", message, meta));
  },
};

module.exports = logger;
