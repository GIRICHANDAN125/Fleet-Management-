const { getDb } = require("../config/database");
const driverRepo = require("../repositories/driverRepo");
const activityRepo = require("../repositories/activityRepo");
const AppError = require("../utils/AppError");

async function listDrivers(filters) {
  return driverRepo.findAll(filters);
}

async function getDriverDetails(id) {
  const db = getDb();
  const driver = await driverRepo.findById(id, db);
  if (!driver) {
    throw new AppError("Driver not found", 404);
  }

  const recentTrips = await db("trips as t")
    .join("vehicles as v", "t.vehicle_id", "v.id")
    .where("t.driver_id", id)
    .select(
      "t.id",
      "t.trip_code as tripCode",
      "t.source",
      "t.destination",
      "t.status",
      "t.scheduled_departure as scheduledDeparture",
      "t.actual_distance_km as actualDistanceKm",
      "v.registration_number as vehicleRegistration"
    )
    .orderBy("t.scheduled_departure", "desc")
    .limit(10);

  return {
    ...driver,
    recentTrips,
  };
}

async function createDriver(data) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const existing = await driverRepo.findByLicense(data.licenseNumber, null, trx);
    if (existing) {
      throw new AppError(
        `License number ${data.licenseNumber.toUpperCase()} is already registered`,
        409
      );
    }

    const driver = await driverRepo.create(data, trx);

    await activityRepo.logActivity(
      {
        entityType: "driver",
        entityId: driver.id,
        action: "DRIVER_CREATED",
        summary: `Added driver ${driver.name} (${driver.licenseNumber})`,
      },
      trx
    );

    return driver;
  });
}

async function updateDriver(id, data) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const existing = await driverRepo.findById(id, trx);
    if (!existing) {
      throw new AppError("Driver not found", 404);
    }

    if (data.licenseNumber) {
      const duplicate = await driverRepo.findByLicense(data.licenseNumber, id, trx);
      if (duplicate) {
        throw new AppError(
          `License number ${data.licenseNumber.toUpperCase()} is already registered`,
          409
        );
      }
    }

    const updated = await driverRepo.update(id, data, trx);

    await activityRepo.logActivity(
      {
        entityType: "driver",
        entityId: id,
        action: "DRIVER_UPDATED",
        summary: `Updated driver ${updated.name}`,
      },
      trx
    );

    return updated;
  });
}

async function deleteDriver(id) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const existing = await driverRepo.findById(id, trx);
    if (!existing) {
      throw new AppError("Driver not found", 404);
    }

    const tripCount = await driverRepo.countLinkedTrips(id, trx);
    if (tripCount > 0) {
      throw new AppError(
        `Cannot delete ${existing.name} because they have ${tripCount} linked trip record(s). Mark them Off Duty instead.`,
        409
      );
    }

    await driverRepo.remove(id, trx);

    await activityRepo.logActivity(
      {
        entityType: "driver",
        entityId: id,
        action: "DRIVER_DELETED",
        summary: `Removed driver ${existing.name}`,
      },
      trx
    );

    return { deletedId: id };
  });
}

module.exports = {
  listDrivers,
  getDriverDetails,
  createDriver,
  updateDriver,
  deleteDriver,
};
