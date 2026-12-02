const { buildKnexConfig } = require("./src/config/database");

module.exports = {
  development: buildKnexConfig(),
  production: buildKnexConfig(),
  test: buildKnexConfig({ filename: ":memory:" }),
};
