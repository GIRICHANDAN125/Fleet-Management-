const bcrypt = require("bcryptjs");
const {
  resolvePlaceCoordinates,
  buildRoutePolyline,
  haversineKm,
  interpolatePolyline,
} = require("../../utils/geo");

function daysOffsetISO(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function hoursOffsetISO(hours) {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

async function seedDemoUsers(knex) {
  const hasUsersTable = await knex.schema.hasTable("users");
  if (!hasUsersTable) return;

  const [{ count }] = await knex("users").count("id as count");
  if (Number(count) > 0) return;

  const operatorHash = await bcrypt.hash("FleetOps@2026", 10);
  const adminHash = await bcrypt.hash("AdminOps@2026", 10);

  await knex("users").insert([
    {
      name: "Fleet Operations Manager",
      email: "fleet.operator@gmail.com",
      password_hash: operatorHash,
      role: "operator",
    },
    {
      name: "System Administrator",
      email: "admin@fleet-system.dev",
      password_hash: adminHash,
      role: "admin",
    },
  ]);
}

async function seedFleetData(knex) {
  // Clean in reverse FK order
  await knex("activity_logs").del();
  await knex("vehicle_locations").del();
  await knex("maintenance_records").del();
  await knex("trips").del();
  await knex("vehicles").del();
  await knex("drivers").del();
  if (await knex.schema.hasTable("inquiries")) {
    await knex("inquiries").del();
  }
  if (await knex.schema.hasTable("users")) {
    await knex("users").del();
  }

  // Reset sqlite sequences if applicable so IDs start cleanly on reseed
  const client = knex.client.config.client;
  if (client === "better-sqlite3" || client === "sqlite3") {
    await knex.raw(
      "DELETE FROM sqlite_sequence WHERE name IN ('drivers','vehicles','trips','maintenance_records','vehicle_locations','activity_logs')"
    );
  } else if (client === "pg") {
    for (const t of [
      "drivers",
      "vehicles",
      "trips",
      "maintenance_records",
      "vehicle_locations",
      "activity_logs",
    ]) {
      await knex.raw(`ALTER SEQUENCE ${t}_id_seq RESTART WITH 1`);
    }
  }

  const driverRows = [
    {
      name: "Arjun Reddy",
      phone: "+91 98490 11223",
      email: "arjun.reddy@fleetops.demo",
      license_number: "TS09-2019-004512",
      license_expiry: daysOffsetISO(520),
      experience_years: 8,
      status: "On Trip",
    },
    {
      name: "Vikram Malhotra",
      phone: "+91 98111 44556",
      email: "vikram.m@fleetops.demo",
      license_number: "MH12-2018-009821",
      license_expiry: daysOffsetISO(310),
      experience_years: 10,
      status: "On Trip",
    },
    {
      name: "Karthik Nair",
      phone: "+91 98450 77889",
      email: "karthik.nair@fleetops.demo",
      license_number: "KA01-2020-003344",
      license_expiry: daysOffsetISO(25), // Expiring soon demo warning
      experience_years: 6,
      status: "Available",
    },
    {
      name: "Suresh Patil",
      phone: "+91 97654 22110",
      email: "suresh.patil@fleetops.demo",
      license_number: "MH04-2016-007712",
      license_expiry: daysOffsetISO(640),
      experience_years: 12,
      status: "Available",
    },
    {
      name: "Deepak Sharma",
      phone: "+91 98201 33445",
      email: "deepak.sharma@fleetops.demo",
      license_number: "DL01-2021-006543",
      license_expiry: daysOffsetISO(410),
      experience_years: 5,
      status: "On Trip",
    },
    {
      name: "Manoj Verma",
      phone: "+91 99001 55667",
      email: "manoj.verma@fleetops.demo",
      license_number: "TN07-2017-001190",
      license_expiry: daysOffsetISO(190),
      experience_years: 9,
      status: "Available",
    },
    {
      name: "Rohan Deshmukh",
      phone: "+91 98230 99881",
      email: "rohan.d@fleetops.demo",
      license_number: "GJ01-2015-008823",
      license_expiry: daysOffsetISO(275),
      experience_years: 11,
      status: "Off Duty",
    },
  ];

  const insertedDrivers = await knex("drivers").insert(driverRows).returning("id");
  const driverIds = insertedDrivers.map((r) => (typeof r === "object" ? r.id : r));

  const vehicleRows = [
    {
      registration_number: "TS09EF4821",
      name: "Deccan Hauler 01",
      manufacturer: "Tata Motors",
      model: "Prima 5530.S",
      vehicle_type: "Truck",
      manufacturing_year: 2023,
      fuel_type: "Diesel",
      capacity: "28 Tons",
      current_odometer_km: 64280,
      status: "On Trip",
      last_service_date: daysOffsetISO(-45),
      next_service_date: daysOffsetISO(45),
      assigned_driver_id: driverIds[0],
    },
    {
      registration_number: "MH12TR9034",
      name: "Konkan Express 02",
      manufacturer: "Ashok Leyland",
      model: "AVTR 2820",
      vehicle_type: "Truck",
      manufacturing_year: 2022,
      fuel_type: "Diesel",
      capacity: "18 Tons",
      current_odometer_km: 89410,
      status: "On Trip",
      last_service_date: daysOffsetISO(-70),
      next_service_date: daysOffsetISO(12), // Upcoming service
      assigned_driver_id: driverIds[1],
    },
    {
      registration_number: "KA01VN3118",
      name: "Metro Sprinter 03",
      manufacturer: "Force Motors",
      model: "Traveller 3350",
      vehicle_type: "Van",
      manufacturing_year: 2024,
      fuel_type: "Diesel",
      capacity: "2.5 Tons",
      current_odometer_km: 21540,
      status: "Available",
      last_service_date: daysOffsetISO(-20),
      next_service_date: daysOffsetISO(70),
      assigned_driver_id: driverIds[2],
    },
    {
      registration_number: "MH04BS7740",
      name: "Sahyadri Coach 04",
      manufacturer: "Volvo",
      model: "9400 B8R",
      vehicle_type: "Bus",
      manufacturing_year: 2021,
      fuel_type: "Diesel",
      capacity: "45 Seats",
      current_odometer_km: 142300,
      status: "Maintenance",
      last_service_date: daysOffsetISO(-120),
      next_service_date: daysOffsetISO(-5), // Overdue service
      assigned_driver_id: driverIds[3],
    },
    {
      registration_number: "DL01EV5502",
      name: "Capital Volt 05",
      manufacturer: "Tata Motors",
      model: "Ace EV",
      vehicle_type: "Van",
      manufacturing_year: 2024,
      fuel_type: "Electric",
      capacity: "1.2 Tons",
      current_odometer_km: 14820,
      status: "On Trip",
      last_service_date: daysOffsetISO(-30),
      next_service_date: daysOffsetISO(60),
      assigned_driver_id: driverIds[4],
    },
    {
      registration_number: "TN07CR2209",
      name: "Coromandel Runner 06",
      manufacturer: "BharatBenz",
      model: "1617R",
      vehicle_type: "Truck",
      manufacturing_year: 2023,
      fuel_type: "Diesel",
      capacity: "16 Tons",
      current_odometer_km: 51900,
      status: "Available",
      last_service_date: daysOffsetISO(-80),
      next_service_date: daysOffsetISO(8), // Upcoming service
      assigned_driver_id: driverIds[5],
    },
    {
      registration_number: "GJ01FL6612",
      name: "Sabarmati Fleet 07",
      manufacturer: "Mahindra",
      model: "Blazo X 35",
      vehicle_type: "Trailer",
      manufacturing_year: 2022,
      fuel_type: "Diesel",
      capacity: "35 Tons",
      current_odometer_km: 112600,
      status: "Available",
      last_service_date: daysOffsetISO(-95),
      next_service_date: daysOffsetISO(-2), // Overdue service
      assigned_driver_id: null,
    },
    {
      registration_number: "KA05SD1194",
      name: "Bengaluru Utility 08",
      manufacturer: "Toyota",
      model: "Hilux Fleet",
      vehicle_type: "Car",
      manufacturing_year: 2023,
      fuel_type: "Hybrid",
      capacity: "5 Seats / 800 kg",
      current_odometer_km: 33450,
      status: "Inactive",
      last_service_date: daysOffsetISO(-50),
      next_service_date: daysOffsetISO(40),
      assigned_driver_id: null,
    },
  ];

  const insertedVehicles = await knex("vehicles").insert(vehicleRows).returning("id");
  const vehicleIds = insertedVehicles.map((r) => (typeof r === "object" ? r.id : r));

  function makeTrip({
    tripCode,
    vehicleIdx,
    driverIdx,
    source,
    destination,
    depHours,
    arrHours,
    actualDepHours = null,
    actualArrHours = null,
    actualDist = null,
    actualDur = null,
    status,
    notes,
  }) {
    const start = resolvePlaceCoordinates(source);
    const end = resolvePlaceCoordinates(destination);
    const polyline = buildRoutePolyline(start, end, 28);
    const estDistance = Math.round(haversineKm(start, end) * 1.18);

    return {
      trip_code: tripCode,
      vehicle_id: vehicleIds[vehicleIdx],
      driver_id: driverIds[driverIdx],
      source,
      destination,
      source_lat: start[0],
      source_lng: start[1],
      dest_lat: end[0],
      dest_lng: end[1],
      route_polyline: JSON.stringify(polyline),
      scheduled_departure: hoursOffsetISO(depHours),
      scheduled_arrival: hoursOffsetISO(arrHours),
      actual_departure: actualDepHours !== null ? hoursOffsetISO(actualDepHours) : null,
      actual_arrival: actualArrHours !== null ? hoursOffsetISO(actualArrHours) : null,
      estimated_distance_km: estDistance,
      actual_distance_km: actualDist,
      actual_duration_min: actualDur,
      status,
      notes,
    };
  }

  const tripRows = [
    // 3 In Progress trips (actively moving in simulation)
    makeTrip({
      tripCode: "TRP-2041",
      vehicleIdx: 0,
      driverIdx: 0,
      source: "Hyderabad",
      destination: "Bengaluru",
      depHours: -4,
      arrHours: 6,
      actualDepHours: -3.8,
      status: "In Progress",
      notes: "Electronics pallet freight — NH44 corridor",
    }),
    makeTrip({
      tripCode: "TRP-2042",
      vehicleIdx: 1,
      driverIdx: 1,
      source: "Mumbai",
      destination: "Pune",
      depHours: -1.5,
      arrHours: 2.5,
      actualDepHours: -1.4,
      status: "In Progress",
      notes: "Cold-chain pharmaceuticals dispatch",
    }),
    makeTrip({
      tripCode: "TRP-2043",
      vehicleIdx: 4,
      driverIdx: 4,
      source: "New Delhi",
      destination: "Jaipur",
      depHours: -2,
      arrHours: 3.5,
      actualDepHours: -1.9,
      status: "In Progress",
      notes: "EV last-mile hub replenishment",
    }),
    // 2 Scheduled trips
    makeTrip({
      tripCode: "TRP-2044",
      vehicleIdx: 2,
      driverIdx: 2,
      source: "Bengaluru",
      destination: "Chennai",
      depHours: 5,
      arrHours: 11,
      status: "Scheduled",
      notes: "Priority retail parcel load",
    }),
    makeTrip({
      tripCode: "TRP-2045",
      vehicleIdx: 5,
      driverIdx: 5,
      source: "Chennai",
      destination: "Vijayawada",
      depHours: 14,
      arrHours: 22,
      status: "Scheduled",
      notes: "Industrial spare parts transfer",
    }),
    // 4 Completed trips (historical data for reports & analytics)
    makeTrip({
      tripCode: "TRP-2035",
      vehicleIdx: 0,
      driverIdx: 0,
      source: "Hyderabad",
      destination: "Visakhapatnam",
      depHours: -96,
      arrHours: -84,
      actualDepHours: -95.8,
      actualArrHours: -84.5,
      actualDist: 625,
      actualDur: 678,
      status: "Completed",
      notes: "Port container delivery completed on schedule",
    }),
    makeTrip({
      tripCode: "TRP-2036",
      vehicleIdx: 1,
      driverIdx: 1,
      source: "Mumbai",
      destination: "Goa",
      depHours: -140,
      arrHours: -129,
      actualDepHours: -140,
      actualArrHours: -128.5,
      actualDist: 582,
      actualDur: 690,
      status: "Completed",
      notes: "FMCG regional warehouse restock",
    }),
    makeTrip({
      tripCode: "TRP-2037",
      vehicleIdx: 2,
      driverIdx: 2,
      source: "Bengaluru",
      destination: "Coimbatore",
      depHours: -72,
      arrHours: -65,
      actualDepHours: -71.9,
      actualArrHours: -65.2,
      actualDist: 365,
      actualDur: 402,
      status: "Completed",
      notes: "E-commerce express linehaul",
    }),
    makeTrip({
      tripCode: "TRP-2038",
      vehicleIdx: 5,
      driverIdx: 5,
      source: "Chennai",
      destination: "Bengaluru",
      depHours: -48,
      arrHours: -41,
      actualDepHours: -48,
      actualArrHours: -41.5,
      actualDist: 348,
      actualDur: 390,
      status: "Completed",
      notes: "Automotive components batch #88",
    }),
    // 1 Cancelled trip
    makeTrip({
      tripCode: "TRP-2039",
      vehicleIdx: 6,
      driverIdx: 3,
      source: "Ahmedabad",
      destination: "Surat",
      depHours: -24,
      arrHours: -19,
      status: "Cancelled",
      notes: "Cancelled due to consignee warehouse rescheduling",
    }),
  ];

  const insertedTrips = await knex("trips").insert(tripRows).returning("id");
  const tripIds = insertedTrips.map((r) => (typeof r === "object" ? r.id : r));

  // Seed Maintenance Records
  const maintenanceRows = [
    {
      vehicle_id: vehicleIds[3], // Sahyadri Coach (In Maintenance)
      maintenance_type: "Brake Service",
      service_date: daysOffsetISO(-1),
      next_service_date: daysOffsetISO(90),
      odometer_at_service_km: 142300,
      cost: 28500,
      vendor: "Volvo Authorized Service Center",
      status: "In Progress",
      description: "Full air brake pad replacement and caliper inspection",
    },
    {
      vehicle_id: vehicleIds[0],
      maintenance_type: "Preventive Service",
      service_date: daysOffsetISO(-45),
      next_service_date: daysOffsetISO(45),
      odometer_at_service_km: 60100,
      cost: 16400,
      vendor: "Tata FleetCare Hyderabad",
      status: "Completed",
      description: "60,000 km scheduled preventive service & oil filter change",
    },
    {
      vehicle_id: vehicleIds[1],
      maintenance_type: "Tire Replacement",
      service_date: daysOffsetISO(-70),
      next_service_date: daysOffsetISO(12),
      odometer_at_service_km: 85000,
      cost: 44200,
      vendor: "Michelin Commercial Hub",
      status: "Completed",
      description: "Rear axle radial tire replacement and wheel alignment",
    },
    {
      vehicle_id: vehicleIds[2],
      maintenance_type: "Oil Change",
      service_date: daysOffsetISO(-20),
      next_service_date: daysOffsetISO(70),
      odometer_at_service_km: 20000,
      cost: 7800,
      vendor: "Force Service Bengaluru",
      status: "Completed",
      description: "Synthetic engine oil and coolant top-up",
    },
    {
      vehicle_id: vehicleIds[4],
      maintenance_type: "Inspection",
      service_date: daysOffsetISO(-30),
      next_service_date: daysOffsetISO(60),
      odometer_at_service_km: 13500,
      cost: 4500,
      vendor: "Tata EV Diagnostics",
      status: "Completed",
      description: "High-voltage battery health & regenerative braking check",
    },
    {
      vehicle_id: vehicleIds[5],
      maintenance_type: "Preventive Service",
      service_date: daysOffsetISO(-80),
      next_service_date: daysOffsetISO(8),
      odometer_at_service_km: 49200,
      cost: 19200,
      vendor: "BharatBenz Chennai",
      status: "Completed",
      description: "50,000 km periodic service & transmission fluid flush",
    },
    {
      vehicle_id: vehicleIds[6],
      maintenance_type: "Engine Repair",
      service_date: daysOffsetISO(-95),
      next_service_date: daysOffsetISO(-2), // Overdue
      odometer_at_service_km: 109400,
      cost: 35600,
      vendor: "Mahindra Heavy Workshop",
      status: "Completed",
      description: "Turbocharger hose replacement and EGR valve cleaning",
    },
    {
      vehicle_id: vehicleIds[1],
      maintenance_type: "Inspection",
      service_date: daysOffsetISO(12),
      next_service_date: daysOffsetISO(102),
      odometer_at_service_km: 90000,
      cost: 6500,
      vendor: "Ashok Leyland Pune",
      status: "Scheduled",
      description: "Upcoming 90,000 km statutory fitness & emissions inspection",
    },
    {
      vehicle_id: vehicleIds[5],
      maintenance_type: "Oil Change",
      service_date: daysOffsetISO(8),
      next_service_date: daysOffsetISO(98),
      odometer_at_service_km: 52500,
      cost: 11200,
      vendor: "BharatBenz Chennai",
      status: "Scheduled",
      description: "Scheduled oil, fuel filter, and suspension bush check",
    },
  ];

  await knex("maintenance_records").insert(maintenanceRows);

  // Seed initial Vehicle Locations (active trips positioned along their route polyline)
  const initialProgress = [38, 52, 26];
  const locationRows = [];

  for (let i = 0; i < 3; i += 1) {
    const polyline = JSON.parse(tripRows[i].route_polyline);
    const pos = interpolatePolyline(polyline, initialProgress[i]);
    locationRows.push({
      vehicle_id: vehicleIds[i === 2 ? 4 : i],
      trip_id: tripIds[i],
      latitude: pos.lat,
      longitude: pos.lng,
      speed_kmh: [64, 58, 52][i],
      heading: pos.heading,
      is_simulated: true,
      progress_pct: initialProgress[i],
      recorded_at: new Date().toISOString(),
    });
  }

  // Also seed stationary coordinates for non-trip vehicles so every vehicle has a known depot location
  const depotLocations = [
    { vehicleIdx: 2, city: "Bengaluru" },
    { vehicleIdx: 3, city: "Pune" },
    { vehicleIdx: 5, city: "Chennai" },
    { vehicleIdx: 6, city: "Ahmedabad" },
    { vehicleIdx: 7, city: "Bengaluru" },
  ];

  for (const dep of depotLocations) {
    const [lat, lng] = resolvePlaceCoordinates(dep.city);
    locationRows.push({
      vehicle_id: vehicleIds[dep.vehicleIdx],
      trip_id: null,
      latitude: lat,
      longitude: lng,
      speed_kmh: 0,
      heading: 0,
      is_simulated: true,
      progress_pct: 0,
      recorded_at: new Date().toISOString(),
    });
  }

  await knex("vehicle_locations").insert(locationRows);

  // Seed Activity Logs
  await knex("activity_logs").insert([
    {
      entity_type: "trip",
      entity_id: tripIds[0],
      action: "TRIP_STARTED",
      summary: "Trip TRP-2041 (Hyderabad → Bengaluru) started with TS09EF4821",
      created_at: hoursOffsetISO(-3.8),
    },
    {
      entity_type: "trip",
      entity_id: tripIds[1],
      action: "TRIP_STARTED",
      summary: "Trip TRP-2042 (Mumbai → Pune) departed with MH12TR9034",
      created_at: hoursOffsetISO(-1.4),
    },
    {
      entity_type: "maintenance",
      entity_id: vehicleIds[3],
      action: "MAINTENANCE_STARTED",
      summary: "MH04BS7740 entered Brake Service at Volvo Authorized Service Center",
      created_at: hoursOffsetISO(-18),
    },
    {
      entity_type: "trip",
      entity_id: tripIds[8],
      action: "TRIP_COMPLETED",
      summary: "Trip TRP-2038 (Chennai → Bengaluru) completed (348 km in 6h 30m)",
      created_at: hoursOffsetISO(-41.5),
    },
    {
      entity_type: "simulation",
      entity_id: null,
      action: "SIMULATION_READY",
      summary: "Simulated GPS telemetry initialized for 8 fleet vehicles",
      created_at: new Date().toISOString(),
    },
  ]);

  await seedDemoUsers(knex);
}

exports.seed = seedFleetData;
exports.seedFleetData = seedFleetData;
exports.seedDemoUsers = seedDemoUsers;
