const { getDb } = require("../config/database");
const maintenanceRepo = require("../repositories/maintenanceRepo");
const vehicleRepo = require("../repositories/vehicleRepo");
const activityRepo = require("../repositories/activityRepo");
const AppError = require("../utils/AppError");

async function listMaintenance(filters) {
  const db = getDb();
  const result = await maintenanceRepo.findAll(filters, db);
  const today = new Date().toISOString().slice(0, 10);
  const next30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const allVehicles = await db("vehicles").select(
    "id",
    "registration_number as registrationNumber",
    "name",
    "status",
    "last_service_date as lastServiceDate",
    "next_service_date as nextServiceDate"
  );

  const overdueVehicles = allVehicles.filter(
    (v) => v.nextServiceDate && v.nextServiceDate < today
  );
  const upcomingVehicles = allVehicles.filter(
    (v) => v.nextServiceDate && v.nextServiceDate >= today && v.nextServiceDate <= next30
  );

  const [{ totalCost }] = await db("maintenance_records").sum("cost as totalCost");
  const [{ inProgressCount }] = await db("maintenance_records")
    .where({ status: "In Progress" })
    .count("id as inProgressCount");

  return {
    ...result,
    summary: {
      totalSpend: Number(totalCost || 0),
      inProgressCount: Number(inProgressCount || 0),
      overdueCount: overdueVehicles.length,
      upcomingCount: upcomingVehicles.length,
      overdueVehicles,
      upcomingVehicles,
    },
  };
}

async function createMaintenance(data) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const vehicle = await vehicleRepo.findById(data.vehicleId, trx);
    if (!vehicle) throw new AppError("Selected vehicle not found", 404);

    if (data.status === "In Progress" && vehicle.status === "On Trip") {
      throw new AppError(
        `Vehicle ${vehicle.registrationNumber} is currently On Trip. Complete or cancel its trip before starting maintenance.`,
        409
      );
    }

    const record = await maintenanceRepo.create(data, trx);

    const vehicleUpdates = {};
    if (data.status === "In Progress") {
      vehicleUpdates.status = "Maintenance";
    } else if (data.status === "Completed") {
      if (!vehicle.lastServiceDate || data.serviceDate >= vehicle.lastServiceDate) {
        vehicleUpdates.lastServiceDate = data.serviceDate;
      }
      if (data.nextServiceDate) {
        vehicleUpdates.nextServiceDate = data.nextServiceDate;
      }
      if (
        data.odometerAtServiceKm != null &&
        Number(data.odometerAtServiceKm) > Number(vehicle.currentOdometerKm || 0)
      ) {
        vehicleUpdates.currentOdometerKm = Number(data.odometerAtServiceKm);
      }
    }

    if (Object.keys(vehicleUpdates).length > 0) {
      await vehicleRepo.update(vehicle.id, vehicleUpdates, trx);
    }

    await activityRepo.logActivity(
      {
        entityType: "maintenance",
        entityId: record.id,
        action: "MAINTENANCE_LOGGED",
        summary: `${record.maintenanceType} (${record.status}) logged for ${vehicle.registrationNumber}`,
      },
      trx
    );

    return record;
  });
}

async function updateMaintenance(id, data) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const existing = await maintenanceRepo.findById(id, trx);
    if (!existing) throw new AppError("Maintenance record not found", 404);

    const targetVehicleId = data.vehicleId ?? existing.vehicleId;
    const vehicle = await vehicleRepo.findById(targetVehicleId, trx);
    if (!vehicle) throw new AppError("Vehicle not found", 404);

    if (data.status === "In Progress" && vehicle.status === "On Trip") {
      throw new AppError(
        `Vehicle ${vehicle.registrationNumber} is currently On Trip and cannot enter maintenance`,
        409
      );
    }

    const updated = await maintenanceRepo.update(id, data, trx);

    const vehicleUpdates = {};
    if (updated.status === "In Progress") {
      vehicleUpdates.status = "Maintenance";
    } else if (updated.status === "Completed") {
      if (existing.status === "In Progress" && vehicle.status === "Maintenance") {
        vehicleUpdates.status = "Available";
      }
      vehicleUpdates.lastServiceDate = updated.serviceDate;
      if (updated.nextServiceDate) {
        vehicleUpdates.nextServiceDate = updated.nextServiceDate;
      }
    } else if (
      updated.status === "Scheduled" &&
      existing.status === "In Progress" &&
      vehicle.status === "Maintenance"
    ) {
      vehicleUpdates.status = "Available";
    }

    if (Object.keys(vehicleUpdates).length > 0) {
      await vehicleRepo.update(vehicle.id, vehicleUpdates, trx);
    }

    await activityRepo.logActivity(
      {
        entityType: "maintenance",
        entityId: id,
        action: "MAINTENANCE_UPDATED",
        summary: `Updated ${updated.maintenanceType} for ${vehicle.registrationNumber} (${updated.status})`,
      },
      trx
    );

    return updated;
  });
}

async function deleteMaintenance(id) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const existing = await maintenanceRepo.findById(id, trx);
    if (!existing) throw new AppError("Maintenance record not found", 404);

    await maintenanceRepo.remove(id, trx);

    if (existing.status === "In Progress") {
      const [{ count }] = await trx("maintenance_records")
        .where({ vehicle_id: existing.vehicleId, status: "In Progress" })
        .count("id as count");
      if (Number(count) === 0) {
        const vehicle = await vehicleRepo.findById(existing.vehicleId, trx);
        if (vehicle && vehicle.status === "Maintenance") {
          await vehicleRepo.update(vehicle.id, { status: "Available" }, trx);
        }
      }
    }

    await activityRepo.logActivity(
      {
        entityType: "maintenance",
        entityId: id,
        action: "MAINTENANCE_DELETED",
        summary: `Removed ${existing.maintenanceType} record for ${existing.vehicle.registrationNumber}`,
      },
      trx
    );

    return { deletedId: id };
  });
}

module.exports = {
  listMaintenance,
  createMaintenance,
  updateMaintenance,
  deleteMaintenance,
};
