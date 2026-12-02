const { getDb } = require("../config/database");
const vehicleRepo = require("../repositories/vehicleRepo");
const driverRepo = require("../repositories/driverRepo");
const locationRepo = require("../repositories/locationRepo");
const activityRepo = require("../repositories/activityRepo");
const { resolvePlaceCoordinates } = require("../utils/geo");
const AppError = require("../utils/AppError");

async function listVehicles(filters) {
  return vehicleRepo.findAll(filters);
}

async function getVehicleDetails(id) {
  const db = getDb();
  const vehicle = await vehicleRepo.findById(id, db);
  if (!vehicle) {
    throw new AppError("Vehicle not found", 404);
  }

  const [recentTrips, maintenanceHistory, latestLocation] = await Promise.all([
    db("trips as t")
      .join("drivers as d", "t.driver_id", "d.id")
      .where("t.vehicle_id", id)
      .select(
        "t.id",
        "t.trip_code as tripCode",
        "t.source",
        "t.destination",
        "t.status",
        "t.scheduled_departure as scheduledDeparture",
        "t.actual_distance_km as actualDistanceKm",
        "d.name as driverName"
      )
      .orderBy("t.scheduled_departure", "desc")
      .limit(10),
    db("maintenance_records")
      .where({ vehicle_id: id })
      .select(
        "id",
        "maintenance_type as maintenanceType",
        "service_date as serviceDate",
        "next_service_date as nextServiceDate",
        "cost",
        "status",
        "description"
      )
      .orderBy("service_date", "desc")
      .limit(10),
    locationRepo.getLatestByVehicle(id, db),
  ]);

  return {
    ...vehicle,
    recentTrips,
    maintenanceHistory,
    latestLocation,
  };
}

async function createVehicle(data) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const existing = await vehicleRepo.findByRegistration(
      data.registrationNumber,
      null,
      trx
    );
    if (existing) {
      throw new AppError(
        `Registration number ${data.registrationNumber.toUpperCase()} already exists`,
        409
      );
    }

    if (data.assignedDriverId) {
      const driver = await driverRepo.findById(data.assignedDriverId, trx);
      if (!driver) {
        throw new AppError("Assigned driver not found", 404);
      }
    }

    const vehicle = await vehicleRepo.create(data, trx);

    const [lat, lng] = resolvePlaceCoordinates("Hyderabad", vehicle.id);
    await locationRepo.recordLocation(
      {
        vehicleId: vehicle.id,
        latitude: lat,
        longitude: lng,
        speedKmh: 0,
        heading: 0,
        isSimulated: true,
        progressPct: 0,
      },
      trx
    );

    await activityRepo.logActivity(
      {
        entityType: "vehicle",
        entityId: vehicle.id,
        action: "VEHICLE_CREATED",
        summary: `Added vehicle ${vehicle.registrationNumber} (${vehicle.name})`,
      },
      trx
    );

    return vehicle;
  });
}

async function updateVehicle(id, data) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const existing = await vehicleRepo.findById(id, trx);
    if (!existing) {
      throw new AppError("Vehicle not found", 404);
    }

    if (data.registrationNumber) {
      const duplicate = await vehicleRepo.findByRegistration(
        data.registrationNumber,
        id,
        trx
      );
      if (duplicate) {
        throw new AppError(
          `Registration number ${data.registrationNumber.toUpperCase()} already exists`,
          409
        );
      }
    }

    if (data.assignedDriverId) {
      const driver = await driverRepo.findById(data.assignedDriverId, trx);
      if (!driver) {
        throw new AppError("Assigned driver not found", 404);
      }
    }

    const updated = await vehicleRepo.update(id, data, trx);

    await activityRepo.logActivity(
      {
        entityType: "vehicle",
        entityId: id,
        action: "VEHICLE_UPDATED",
        summary: `Updated vehicle ${updated.registrationNumber}`,
      },
      trx
    );

    return updated;
  });
}

async function deleteVehicle(id) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const existing = await vehicleRepo.findById(id, trx);
    if (!existing) {
      throw new AppError("Vehicle not found", 404);
    }

    const tripCount = await vehicleRepo.countLinkedTrips(id, trx);
    if (tripCount > 0) {
      throw new AppError(
        `Cannot delete ${existing.registrationNumber} because it has ${tripCount} linked trip record(s). Mark it Inactive instead.`,
        409
      );
    }

    await vehicleRepo.remove(id, trx);

    await activityRepo.logActivity(
      {
        entityType: "vehicle",
        entityId: id,
        action: "VEHICLE_DELETED",
        summary: `Deleted vehicle ${existing.registrationNumber} (${existing.name})`,
      },
      trx
    );

    return { deletedId: id };
  });
}

module.exports = {
  listVehicles,
  getVehicleDetails,
  createVehicle,
  updateVehicle,
  deleteVehicle,
};
