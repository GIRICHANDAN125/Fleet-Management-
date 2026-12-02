exports.up = async function up(knex) {
  await knex.schema.createTable("drivers", (table) => {
    table.increments("id").primary();
    table.string("name", 120).notNullable();
    table.string("phone", 32).notNullable();
    table.string("email", 120).nullable();
    table.string("license_number", 64).notNullable().unique();
    table.date("license_expiry").notNullable();
    table.integer("experience_years").notNullable().defaultTo(0);
    table
      .string("status", 32)
      .notNullable()
      .defaultTo("Available");
    table.timestamps(true, true);

    table.index(["status"], "idx_drivers_status");
    table.index(["license_expiry"], "idx_drivers_license_expiry");
  });

  await knex.schema.createTable("vehicles", (table) => {
    table.increments("id").primary();
    table.string("registration_number", 32).notNullable().unique();
    table.string("name", 120).notNullable();
    table.string("manufacturer", 80).notNullable();
    table.string("model", 80).notNullable();
    table.string("vehicle_type", 32).notNullable();
    table.integer("manufacturing_year").notNullable();
    table.string("fuel_type", 32).notNullable();
    table.string("capacity", 64).notNullable();
    table.float("current_odometer_km").notNullable().defaultTo(0);
    table
      .string("status", 32)
      .notNullable()
      .defaultTo("Available");
    table.date("last_service_date").nullable();
    table.date("next_service_date").nullable();
    table
      .integer("assigned_driver_id")
      .unsigned()
      .nullable()
      .references("id")
      .inTable("drivers")
      .onDelete("SET NULL");
    table.timestamps(true, true);

    table.index(["status"], "idx_vehicles_status");
    table.index(["vehicle_type"], "idx_vehicles_type");
    table.index(["assigned_driver_id"], "idx_vehicles_driver");
    table.index(["next_service_date"], "idx_vehicles_next_service");
  });

  await knex.schema.createTable("trips", (table) => {
    table.increments("id").primary();
    table.string("trip_code", 32).notNullable().unique();
    table
      .integer("vehicle_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("vehicles")
      .onDelete("RESTRICT");
    table
      .integer("driver_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("drivers")
      .onDelete("RESTRICT");
    table.string("source", 160).notNullable();
    table.string("destination", 160).notNullable();
    table.float("source_lat").nullable();
    table.float("source_lng").nullable();
    table.float("dest_lat").nullable();
    table.float("dest_lng").nullable();
    table.text("route_polyline").nullable();
    table.timestamp("scheduled_departure").notNullable();
    table.timestamp("scheduled_arrival").notNullable();
    table.timestamp("actual_departure").nullable();
    table.timestamp("actual_arrival").nullable();
    table.float("estimated_distance_km").nullable();
    table.float("actual_distance_km").nullable();
    table.integer("actual_duration_min").nullable();
    table
      .string("status", 32)
      .notNullable()
      .defaultTo("Scheduled");
    table.text("notes").nullable();
    table.timestamps(true, true);

    table.index(["vehicle_id"], "idx_trips_vehicle");
    table.index(["driver_id"], "idx_trips_driver");
    table.index(["status"], "idx_trips_status");
    table.index(["scheduled_departure"], "idx_trips_scheduled_dep");
  });

  await knex.schema.createTable("maintenance_records", (table) => {
    table.increments("id").primary();
    table
      .integer("vehicle_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("vehicles")
      .onDelete("CASCADE");
    table.string("maintenance_type", 80).notNullable();
    table.date("service_date").notNullable();
    table.date("next_service_date").nullable();
    table.float("odometer_at_service_km").nullable();
    table.float("cost").notNullable().defaultTo(0);
    table.string("vendor", 120).nullable();
    table
      .string("status", 32)
      .notNullable()
      .defaultTo("Completed");
    table.text("description").notNullable();
    table.timestamps(true, true);

    table.index(["vehicle_id"], "idx_maintenance_vehicle");
    table.index(["service_date"], "idx_maintenance_service_date");
    table.index(["next_service_date"], "idx_maintenance_next_service");
    table.index(["status"], "idx_maintenance_status");
  });

  await knex.schema.createTable("vehicle_locations", (table) => {
    table.increments("id").primary();
    table
      .integer("vehicle_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("vehicles")
      .onDelete("CASCADE");
    table
      .integer("trip_id")
      .unsigned()
      .nullable()
      .references("id")
      .inTable("trips")
      .onDelete("SET NULL");
    table.float("latitude").notNullable();
    table.float("longitude").notNullable();
    table.float("speed_kmh").notNullable().defaultTo(0);
    table.float("heading").notNullable().defaultTo(0);
    table.boolean("is_simulated").notNullable().defaultTo(true);
    table.float("progress_pct").notNullable().defaultTo(0);
    table.timestamp("recorded_at").notNullable().defaultTo(knex.fn.now());

    table.index(["vehicle_id", "recorded_at"], "idx_locations_vehicle_time");
    table.index(["trip_id"], "idx_locations_trip");
  });

  await knex.schema.createTable("activity_logs", (table) => {
    table.increments("id").primary();
    table.string("entity_type", 32).notNullable();
    table.integer("entity_id").nullable();
    table.string("action", 64).notNullable();
    table.string("summary", 255).notNullable();
    table.timestamp("created_at").notNullable().defaultTo(knex.fn.now());

    table.index(["entity_type"], "idx_activity_entity");
    table.index(["created_at"], "idx_activity_created");
  });
};

exports.down = async function down(knex) {
  await knex.schema.dropTableIfExists("activity_logs");
  await knex.schema.dropTableIfExists("vehicle_locations");
  await knex.schema.dropTableIfExists("maintenance_records");
  await knex.schema.dropTableIfExists("trips");
  await knex.schema.dropTableIfExists("vehicles");
  await knex.schema.dropTableIfExists("drivers");
};
