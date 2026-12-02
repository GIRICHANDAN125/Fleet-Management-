exports.up = async function up(knex) {
  await knex.schema.createTable("users", (table) => {
    table.increments("id").primary();
    table.string("name", 120).notNullable();
    table.string("email", 160).notNullable().unique();
    table.string("password_hash", 255).notNullable();
    table.string("role", 32).notNullable().defaultTo("operator");
    table.timestamps(true, true);

    table.index(["email"], "idx_users_email");
  });
};

exports.down = async function down(knex) {
  await knex.schema.dropTableIfExists("users");
};
