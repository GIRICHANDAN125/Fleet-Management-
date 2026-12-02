exports.up = async function up(knex) {
  await knex.schema.createTable("inquiries", (table) => {
    table.increments("id").primary();
    table.string("full_name", 120).notNullable();
    table.string("work_email", 160).notNullable();
    table.string("company", 160).nullable();
    table.string("phone", 40).nullable();
    table.string("interest", 80).notNullable();
    table.text("message").nullable();
    table.string("status", 32).notNullable().defaultTo("Pending");
    table
      .integer("reviewed_by_user_id")
      .unsigned()
      .nullable()
      .references("id")
      .inTable("users")
      .onDelete("SET NULL");
    table.timestamp("reviewed_at").nullable();
    table.timestamps(true, true);

    table.index(["status"], "idx_inquiries_status");
    table.index(["created_at"], "idx_inquiries_created_at");
    table.index(["work_email"], "idx_inquiries_work_email");
  });
};

exports.down = async function down(knex) {
  await knex.schema.dropTableIfExists("inquiries");
};
