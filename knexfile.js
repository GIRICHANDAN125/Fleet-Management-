const env = require("./src/config/env");
const { buildKnexConfig } = require("./src/config/database");

const migrationOverrides = env.databaseUrlUnpooled
  ? { connectionString: env.databaseUrlUnpooled }
  : {};

module.exports = {
  development: buildKnexConfig(migrationOverrides),
  production: buildKnexConfig(migrationOverrides),
  test: buildKnexConfig({ client: "better-sqlite3", filename: ":memory:" }),
};
