import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import knex from "knex";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { buildKnexConfig, setDb, closeDb } = require("../src/config/database");
const { seedFleetData } = require("../src/db/seeds/01_fleet_seed");
const inquiryRoutes = require("../src/routes/inquiryRoutes");
const createApp = require("../src/app");

let app;
let testDb;

beforeAll(async () => {
  testDb = knex(buildKnexConfig({ filename: ":memory:" }));
  setDb(testDb);
  await testDb.migrate.latest();
  app = createApp();
});

beforeEach(async () => {
  inquiryRoutes.inquirySubmitLimiter.reset();
  await seedFleetData(testDb);
});

afterAll(async () => {
  await closeDb();
});

describe("Fleet Management API (Relational DB Integration)", () => {
  it("returns health status and seeded dashboard KPIs", async () => {
    const health = await request(app).get("/api/health");
    expect(health.status).toBe(200);
    expect(health.body.success).toBe(true);
    expect(health.body.data.status).toBe("ok");

    const dash = await request(app).get("/api/dashboard");
    expect(dash.status).toBe(200);
    expect(dash.body.data.kpis.totalVehicles).toBe(8);
    expect(dash.body.data.kpis.totalDrivers).toBe(7);
    expect(dash.body.data.kpis.totalTrips).toBe(10);
    expect(dash.body.data.kpis.onTripVehicles).toBe(3);
    expect(dash.body.data.kpis.maintenanceVehicles).toBe(1);
    expect(dash.body.data.kpis.overdueMaintenanceCount).toBeGreaterThanOrEqual(2);
    expect(dash.body.data.recentActivity.length).toBeGreaterThan(0);
  });

  it("supports Vehicle CRUD, duplicate registration check, validation, and FK delete protection", async () => {
    // Validation failure
    const invalid = await request(app).post("/api/vehicles").send({
      registrationNumber: "X",
      name: "",
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.success).toBe(false);

    // Create vehicle
    const created = await request(app).post("/api/vehicles").send({
      registrationNumber: "KA09NEW101",
      name: "Test Cargo 99",
      manufacturer: "Tata Motors",
      model: "LPT 1618",
      vehicleType: "Truck",
      manufacturingYear: 2024,
      fuelType: "Diesel",
      capacity: "16 Tons",
      currentOdometerKm: 1200,
      status: "Available",
    });
    expect(created.status).toBe(201);
    const vehicleId = created.body.data.id;
    expect(created.body.data.registrationNumber).toBe("KA09NEW101");

    // Duplicate registration rejected
    const dup = await request(app).post("/api/vehicles").send({
      registrationNumber: "ka09new101",
      name: "Duplicate",
      manufacturer: "Tata Motors",
      model: "LPT",
      vehicleType: "Truck",
      manufacturingYear: 2024,
      fuelType: "Diesel",
      capacity: "10 Tons",
    });
    expect(dup.status).toBe(409);

    // Search & filter
    const list = await request(app).get("/api/vehicles?search=KA09NEW101&status=Available");
    expect(list.status).toBe(200);
    expect(list.body.data.items).toHaveLength(1);

    // Update vehicle
    const updated = await request(app).put(`/api/vehicles/${vehicleId}`).send({
      name: "Test Cargo 99 Updated",
      currentOdometerKm: 1500,
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.name).toBe("Test Cargo 99 Updated");

    // Delete unlinked vehicle succeeds
    const deleted = await request(app).delete(`/api/vehicles/${vehicleId}`);
    expect(deleted.status).toBe(200);

    // Delete seeded vehicle with trips blocked (409)
    const blocked = await request(app).delete("/api/vehicles/1");
    expect(blocked.status).toBe(409);
  });

  it("supports Driver CRUD, duplicate license protection, and FK delete protection", async () => {
    const created = await request(app).post("/api/drivers").send({
      name: "Nitin Kulkarni",
      phone: "+91 98765 00011",
      email: "nitin@fleetops.demo",
      licenseNumber: "MH14-2022-776655",
      licenseExpiry: "2028-06-30",
      experienceYears: 7,
      status: "Available",
    });
    expect(created.status).toBe(201);
    const driverId = created.body.data.id;

    const dup = await request(app).post("/api/drivers").send({
      name: "Another Name",
      phone: "+91 98765 00012",
      licenseNumber: "MH14-2022-776655",
      licenseExpiry: "2028-06-30",
      experienceYears: 4,
    });
    expect(dup.status).toBe(409);

    const updated = await request(app).put(`/api/drivers/${driverId}`).send({
      experienceYears: 8,
      status: "Off Duty",
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.experienceYears).toBe(8);

    const del = await request(app).delete(`/api/drivers/${driverId}`);
    expect(del.status).toBe(200);

    // Seeded driver with trips cannot be deleted
    const blocked = await request(app).delete("/api/drivers/1");
    expect(blocked.status).toBe(409);
  });

  it("prevents overlapping active trips and synchronizes trip lifecycle with vehicle/driver status", async () => {
    // Vehicle 3 (Available) and Driver 3 (Available) have a Scheduled trip TRP-2044 at +5h to +11h.
    // Attempting to book Vehicle 3 in an overlapping window (+6h to +9h) must fail with 409.
    const depOverlap = new Date(Date.now() + 6 * 3600 * 1000).toISOString();
    const arrOverlap = new Date(Date.now() + 9 * 3600 * 1000).toISOString();

    const overlapRes = await request(app).post("/api/trips").send({
      vehicleId: 3,
      driverId: 4,
      source: "Bengaluru",
      destination: "Kochi",
      scheduledDeparture: depOverlap,
      scheduledArrival: arrOverlap,
    });
    expect(overlapRes.status).toBe(409);

    // Non-overlapping trip using Available vehicle 7 and driver 4 succeeds
    const depFree = new Date(Date.now() + 30 * 3600 * 1000).toISOString();
    const arrFree = new Date(Date.now() + 36 * 3600 * 1000).toISOString();
    const createdTrip = await request(app).post("/api/trips").send({
      vehicleId: 7,
      driverId: 4,
      source: "Ahmedabad",
      destination: "Jaipur",
      scheduledDeparture: depFree,
      scheduledArrival: arrFree,
      notes: "Industrial equipment run",
    });
    expect(createdTrip.status).toBe(201);
    const tripId = createdTrip.body.data.id;
    expect(createdTrip.body.data.status).toBe("Scheduled");

    // Start trip -> vehicle 7 & driver 4 become On Trip
    const started = await request(app)
      .patch(`/api/trips/${tripId}/status`)
      .send({ status: "In Progress" });
    expect(started.status).toBe(200);
    expect(started.body.data.status).toBe("In Progress");

    const vAfterStart = await request(app).get("/api/vehicles/7");
    expect(vAfterStart.body.data.status).toBe("On Trip");

    // Complete trip -> odometer increases, vehicle & driver return to Available
    const prevOdo = vAfterStart.body.data.currentOdometerKm;
    const completed = await request(app)
      .patch(`/api/trips/${tripId}/status`)
      .send({ status: "Completed", actualDistanceKm: 640, actualDurationMin: 580 });
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe("Completed");
    expect(completed.body.data.actualDistanceKm).toBe(640);

    const vAfterComplete = await request(app).get("/api/vehicles/7");
    expect(vAfterComplete.body.data.status).toBe("Available");
    expect(vAfterComplete.body.data.currentOdometerKm).toBe(prevOdo + 640);
  });

  it("manages maintenance records and updates vehicle maintenance status", async () => {
    // Vehicle 1 is On Trip -> starting In Progress maintenance must be rejected
    const conflict = await request(app).post("/api/maintenance").send({
      vehicleId: 1,
      maintenanceType: "Oil Change",
      serviceDate: "2026-12-03",
      cost: 5000,
      status: "In Progress",
      description: "Routine oil change",
    });
    expect(conflict.status).toBe(409);

    // Vehicle 7 is Available -> start In Progress maintenance
    const created = await request(app).post("/api/maintenance").send({
      vehicleId: 7,
      maintenanceType: "Tire Replacement",
      serviceDate: "2026-12-03",
      nextServiceDate: "2027-03-03",
      cost: 22000,
      vendor: "Apollo Commercial",
      status: "In Progress",
      description: "Front axle tire replacement",
    });
    expect(created.status).toBe(201);
    const maintId = created.body.data.id;

    const vMaint = await request(app).get("/api/vehicles/7");
    expect(vMaint.body.data.status).toBe("Maintenance");

    // Complete maintenance -> restores vehicle to Available
    const done = await request(app).put(`/api/maintenance/${maintId}`).send({
      status: "Completed",
    });
    expect(done.status).toBe(200);

    const vReady = await request(app).get("/api/vehicles/7");
    expect(vReady.body.data.status).toBe("Available");
    expect(vReady.body.data.nextServiceDate).toBe("2027-03-03");
  });

  it("advances backend-controlled simulated GPS tracking and computes reports", async () => {
    const before = await request(app).get("/api/tracking");
    expect(before.status).toBe(200);
    expect(before.body.data.simulation.isSimulated).toBe(true);
    expect(before.body.data.vehicles).toHaveLength(8);

    const v1Before = before.body.data.vehicles.find((v) => v.id === 1);
    const prevProgress = v1Before.location.progressPct;

    const stepRes = await request(app).post("/api/tracking/simulate/step");
    expect(stepRes.status).toBe(200);
    expect(stepRes.body.data.updatedCount).toBe(3);

    const after = await request(app).get("/api/tracking");
    const v1After = after.body.data.vehicles.find((v) => v.id === 1);
    expect(v1After.location.progressPct).toBeGreaterThan(prevProgress);

    const reports = await request(app).get("/api/reports");
    expect(reports.status).toBe(200);
    expect(reports.body.data.summary.totalDistanceTravelledKm).toBeGreaterThan(1500);
    expect(reports.body.data.vehicleUtilization).toHaveLength(8);
    expect(reports.body.data.driverTripStats).toHaveLength(7);
  });

  it("supports optional email/password authentication with bcrypt hashing and protects private routes while keeping guest demo open", async () => {
    // Public guest dashboard remains accessible without token
    const guestDash = await request(app).get("/api/dashboard");
    expect(guestDash.status).toBe(200);

    // Protected routes reject unauthenticated requests
    const unauthMe = await request(app).get("/api/auth/me");
    expect(unauthMe.status).toBe(401);
    const unauthAccount = await request(app).get("/api/auth/account");
    expect(unauthAccount.status).toBe(401);

    // Wrong password rejected
    const badLogin = await request(app).post("/api/auth/login").send({
      email: "fleet.operator@gmail.com",
      password: "WrongPassword123",
    });
    expect(badLogin.status).toBe(401);

    // Seeded Gmail demo operator logs in cleanly
    const okLogin = await request(app).post("/api/auth/login").send({
      email: "fleet.operator@gmail.com",
      password: "FleetOps@2026",
    });
    expect(okLogin.status).toBe(200);
    expect(okLogin.body.data.token).toBeTruthy();
    expect(okLogin.body.data.user.email).toBe("fleet.operator@gmail.com");
    expect(okLogin.body.data.user.password_hash).toBeUndefined();

    // Protected route succeeds with Bearer token
    const authAccount = await request(app)
      .get("/api/auth/account")
      .set("Authorization", `Bearer ${okLogin.body.data.token}`);
    expect(authAccount.status).toBe(200);
    expect(authAccount.body.data.accessMode).toBe("authenticated");
    expect(authAccount.body.data.user.email).toBe("fleet.operator@gmail.com");

    // Public registration is explicitly blocked (403)
    const blockedReg = await request(app).post("/api/auth/register").send({
      name: "Visitor Attempt",
      email: "visitor.attempt@gmail.com",
      password: "VisitorPass@2026",
    });
    expect(blockedReg.status).toBe(403);
    const visitorRow = await testDb("users")
      .where({ email: "visitor.attempt@gmail.com" })
      .first();
    expect(visitorRow).toBeUndefined();

    // Admin-only user provisioning (401 unauth, 403 non-admin, 201 admin)
    const unauthProvision = await request(app).post("/api/auth/users").send({
      name: "Provisioned Operator",
      email: "provisioned@company.com",
      password: "ProvisionPass@2026",
    });
    expect(unauthProvision.status).toBe(401);

    const opProvision = await request(app)
      .post("/api/auth/users")
      .set("Authorization", `Bearer ${okLogin.body.data.token}`)
      .send({
        name: "Provisioned Operator",
        email: "provisioned@company.com",
        password: "ProvisionPass@2026",
      });
    expect(opProvision.status).toBe(403);

    const adminLogin = await request(app).post("/api/auth/login").send({
      email: "admin@fleet-system.dev",
      password: "AdminOps@2026",
    });
    const adminProvision = await request(app)
      .post("/api/auth/users")
      .set("Authorization", `Bearer ${adminLogin.body.data.token}`)
      .send({
        name: "Provisioned Operator",
        email: "provisioned@company.com",
        password: "ProvisionPass@2026",
        role: "operator",
      });
    expect(adminProvision.status).toBe(201);
    expect(adminProvision.body.data.user.email).toBe("provisioned@company.com");

    const dbUser = await testDb("users")
      .where({ email: "provisioned@company.com" })
      .first();
    expect(dbUser.password_hash).not.toBe("ProvisionPass@2026");
    expect(dbUser.password_hash.startsWith("$2")).toBe(true);

    // Newly provisioned user can sign in
    const newLogin = await request(app).post("/api/auth/login").send({
      email: "provisioned@company.com",
      password: "ProvisionPass@2026",
    });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.data.token).toBeTruthy();
  });

  it("stores sanitized service inquiries privately, enforces admin-only review, hides them from guest APIs, and rate-limits spam", async () => {
    // Validation check
    const badInquiry = await request(app).post("/api/inquiries").send({
      fullName: "A",
      workEmail: "not-an-email",
      interest: "Platform access",
    });
    expect(badInquiry.status).toBe(400);

    const [{ count: usersBefore }] = await testDb("users").count("id as count");

    // Valid submission with HTML angle brackets -> sanitized, Pending, no personal details echoed, no user created
    const submitRes = await request(app).post("/api/inquiries").send({
      fullName: "<b>Jordan Vance</b>",
      workEmail: "jordan.vance@logistics.example",
      company: "Northline Freight",
      phone: "+1 555 014 8821",
      interest: "Platform Access",
      message: "Looking to evaluate fleet dispatch and maintenance tracking.",
    });
    expect(submitRes.status).toBe(201);
    expect(submitRes.body.data.status).toBe("Pending");
    expect(submitRes.body.data.emailNotificationConfigured).toBe(false);
    expect(submitRes.body.data.workEmail).toBeUndefined();
    expect(submitRes.body.data.fullName).toBeUndefined();

    const [{ count: usersAfter }] = await testDb("users").count("id as count");
    expect(Number(usersAfter)).toBe(Number(usersBefore));

    const inquiryId = submitRes.body.data.id;

    // Guest dashboard must NOT expose inquiry activity
    const dash = await request(app).get("/api/dashboard");
    expect(dash.status).toBe(200);
    const leaked = dash.body.data.recentActivity.some(
      (a) => a.entityType === "inquiry"
    );
    expect(leaked).toBe(false);

    // Unauthenticated GET /api/inquiries -> 401
    const unauthList = await request(app).get("/api/inquiries");
    expect(unauthList.status).toBe(401);

    // Operator (non-admin) GET /api/inquiries -> 403
    const opLogin = await request(app).post("/api/auth/login").send({
      email: "fleet.operator@gmail.com",
      password: "FleetOps@2026",
    });
    const opList = await request(app)
      .get("/api/inquiries")
      .set("Authorization", `Bearer ${opLogin.body.data.token}`);
    expect(opList.status).toBe(403);

    // Admin login -> can view and mark Reviewed / Approved
    const adminLogin = await request(app).post("/api/auth/login").send({
      email: "admin@fleet-system.dev",
      password: "AdminOps@2026",
    });
    const adminList = await request(app)
      .get("/api/inquiries")
      .set("Authorization", `Bearer ${adminLogin.body.data.token}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.items).toHaveLength(1);
    expect(adminList.body.data.items[0].fullName).toBe("bJordan Vance/b");

    const reviewRes = await request(app)
      .patch(`/api/inquiries/${inquiryId}/status`)
      .set("Authorization", `Bearer ${adminLogin.body.data.token}`)
      .send({ status: "Approved" });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.data.status).toBe("Approved");
    expect(reviewRes.body.data.reviewedBy.email).toBe("admin@fleet-system.dev");

    // Rate limiting after 10 submissions (2 prior POSTs + 8 more = 10 allowed)
    for (let i = 0; i < 8; i += 1) {
      const r = await request(app).post("/api/inquiries").send({
        fullName: "Rate Test",
        workEmail: "rate@example.com",
        interest: "General inquiry",
      });
      expect(r.status).toBe(201);
    }
    const limited = await request(app).post("/api/inquiries").send({
      fullName: "Rate Test Overflow",
      workEmail: "rate@example.com",
      interest: "General inquiry",
    });
    expect(limited.status).toBe(429);
  });
});
