const { getDb } = require("../config/database");
const tripRepo = require("../repositories/tripRepo");
const vehicleRepo = require("../repositories/vehicleRepo");
const driverRepo = require("../repositories/driverRepo");
const locationRepo = require("../repositories/locationRepo");
const activityRepo = require("../repositories/activityRepo");
const {
  resolvePlaceCoordinates,
  buildRoutePolyline,
  haversineKm,
  interpolatePolyline,
} = require("../utils/geo");
const AppError = require("../utils/AppError");

async function generateTripCode(trx) {
  const [{ maxId }] = await trx("trips").max("id as maxId");
  const nextNum = 2041 + Number(maxId || 0);
  return `TRP-${nextNum}`;
}

async function validateActorsAndOverlap({
  vehicleId,
  driverId,
  scheduledDeparture,
  scheduledArrival,
  targetStatus,
  excludeTripId = null,
}, trx) {
  const [vehicle, driver] = await Promise.all([
    vehicleRepo.findById(vehicleId, trx),
    driverRepo.findById(driverId, trx),
  ]);

  if (!vehicle) throw new AppError("Selected vehicle does not exist", 404);
  if (!driver) throw new AppError("Selected driver does not exist", 404);

  if (vehicle.status === "Maintenance" || vehicle.status === "Inactive") {
    throw new AppError(
      `Vehicle ${vehicle.registrationNumber} is currently ${vehicle.status} and cannot be assigned to a trip`,
      409
    );
  }

  if (driver.status === "Off Duty") {
    throw new AppError(
      `Driver ${driver.name} is currently Off Duty and cannot be assigned to a trip`,
      409
    );
  }

  const overlap = await tripRepo.findOverlappingActive(
    {
      vehicleId,
      driverId,
      scheduledDeparture,
      scheduledArrival,
      excludeTripId,
    },
    trx
  );

  if (overlap) {
    const actorConflict =
      overlap.vehicle_id === vehicleId
        ? `Vehicle ${vehicle.registrationNumber}`
        : `Driver ${driver.name}`;
    throw new AppError(
      `${actorConflict} is already assigned to overlapping trip ${overlap.trip_code} (${overlap.source} → ${overlap.destination})`,
      409
    );
  }

  if (targetStatus === "In Progress") {
    const activeConflict = await tripRepo.findInProgressByActor(
      { vehicleId, driverId, excludeTripId },
      trx
    );
    if (activeConflict) {
      throw new AppError(
        `Vehicle or driver already has an active In Progress trip (${activeConflict.trip_code})`,
        409
      );
    }
  }

  return { vehicle, driver };
}

async function listTrips(filters) {
  return tripRepo.findAll(filters);
}

async function getTripById(id) {
  const trip = await tripRepo.findById(id);
  if (!trip) throw new AppError("Trip not found", 404);
  return trip;
}

async function createTrip(data) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const { vehicle, driver } = await validateActorsAndOverlap(
      {
        vehicleId: data.vehicleId,
        driverId: data.driverId,
        scheduledDeparture: data.scheduledDeparture,
        scheduledArrival: data.scheduledArrival,
        targetStatus: data.status,
      },
      trx
    );

    const startCoords = resolvePlaceCoordinates(data.source, data.vehicleId);
    const endCoords = resolvePlaceCoordinates(data.destination, data.driverId);
    const polyline = buildRoutePolyline(startCoords, endCoords, 28);
    const estimatedDistance =
      data.estimatedDistanceKm || Math.max(15, Math.round(haversineKm(startCoords, endCoords) * 1.18));

    const tripCode = await generateTripCode(trx);
    const isStartingNow = data.status === "In Progress";

    const trip = await tripRepo.create(
      {
        trip_code: tripCode,
        vehicle_id: data.vehicleId,
        driver_id: data.driverId,
        source: data.source.trim(),
        destination: data.destination.trim(),
        source_lat: startCoords[0],
        source_lng: startCoords[1],
        dest_lat: endCoords[0],
        dest_lng: endCoords[1],
        route_polyline: JSON.stringify(polyline),
        scheduled_departure: new Date(data.scheduledDeparture).toISOString(),
        scheduled_arrival: new Date(data.scheduledArrival).toISOString(),
        actual_departure: isStartingNow ? new Date().toISOString() : null,
        estimated_distance_km: estimatedDistance,
        status: data.status,
        notes: data.notes || "",
      },
      trx
    );

    if (isStartingNow) {
      await vehicleRepo.update(vehicle.id, { status: "On Trip" }, trx);
      await driverRepo.update(driver.id, { status: "On Trip" }, trx);
      const startPos = interpolatePolyline(polyline, 4);
      await locationRepo.recordLocation(
        {
          vehicleId: vehicle.id,
          tripId: trip.id,
          latitude: startPos.lat,
          longitude: startPos.lng,
          speedKmh: 54,
          heading: startPos.heading,
          isSimulated: true,
          progressPct: 4,
        },
        trx
      );
    }

    await activityRepo.logActivity(
      {
        entityType: "trip",
        entityId: trip.id,
        action: isStartingNow ? "TRIP_STARTED" : "TRIP_SCHEDULED",
        summary: `${trip.tripCode} (${trip.source} → ${trip.destination}) assigned to ${vehicle.registrationNumber}`,
      },
      trx
    );

    return trip;
  });
}

async function updateTrip(id, data) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const existing = await tripRepo.findById(id, trx);
    if (!existing) throw new AppError("Trip not found", 404);

    if (existing.status === "Completed" || existing.status === "Cancelled") {
      throw new AppError(
        `Cannot edit a ${existing.status.toLowerCase()} trip`,
        409
      );
    }

    const nextVehicleId = data.vehicleId ?? existing.vehicleId;
    const nextDriverId = data.driverId ?? existing.driverId;
    const nextDep = data.scheduledDeparture
      ? new Date(data.scheduledDeparture).toISOString()
      : existing.scheduledDeparture;
    const nextArr = data.scheduledArrival
      ? new Date(data.scheduledArrival).toISOString()
      : existing.scheduledArrival;

    if (new Date(nextArr).getTime() <= new Date(nextDep).getTime()) {
      throw new AppError("Scheduled arrival must be after scheduled departure", 400);
    }

    await validateActorsAndOverlap(
      {
        vehicleId: nextVehicleId,
        driverId: nextDriverId,
        scheduledDeparture: nextDep,
        scheduledArrival: nextArr,
        targetStatus: existing.status,
        excludeTripId: id,
      },
      trx
    );

    const payload = {
      vehicle_id: nextVehicleId,
      driver_id: nextDriverId,
      scheduled_departure: nextDep,
      scheduled_arrival: nextArr,
    };

    if (data.notes !== undefined) payload.notes = data.notes;

    if (data.source !== undefined || data.destination !== undefined) {
      const nextSource = data.source ?? existing.source;
      const nextDest = data.destination ?? existing.destination;
      const startCoords = resolvePlaceCoordinates(nextSource, nextVehicleId);
      const endCoords = resolvePlaceCoordinates(nextDest, nextDriverId);
      const polyline = buildRoutePolyline(startCoords, endCoords, 28);
      payload.source = nextSource;
      payload.destination = nextDest;
      payload.source_lat = startCoords[0];
      payload.source_lng = startCoords[1];
      payload.dest_lat = endCoords[0];
      payload.dest_lng = endCoords[1];
      payload.route_polyline = JSON.stringify(polyline);
      payload.estimated_distance_km =
        data.estimatedDistanceKm ||
        Math.max(15, Math.round(haversineKm(startCoords, endCoords) * 1.18));
    } else if (data.estimatedDistanceKm !== undefined) {
      payload.estimated_distance_km = data.estimatedDistanceKm;
    }

    const updated = await tripRepo.update(id, payload, trx);

    await activityRepo.logActivity(
      {
        entityType: "trip",
        entityId: id,
        action: "TRIP_UPDATED",
        summary: `Updated trip ${updated.tripCode}`,
      },
      trx
    );

    return updated;
  });
}

const ALLOWED_TRANSITIONS = {
  Scheduled: ["In Progress", "Cancelled"],
  "In Progress": ["Completed", "Cancelled"],
  Completed: [],
  Cancelled: [],
};

async function transitionTripStatus(id, { status, actualDistanceKm, actualDurationMin }) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const trip = await tripRepo.findById(id, trx);
    if (!trip) throw new AppError("Trip not found", 404);

    if (trip.status === status) return trip;

    const allowed = ALLOWED_TRANSITIONS[trip.status] || [];
    if (!allowed.includes(status)) {
      throw new AppError(
        `Cannot transition trip from ${trip.status} to ${status}`,
        409
      );
    }

    const vehicle = await vehicleRepo.findById(trip.vehicleId, trx);
    const driver = await driverRepo.findById(trip.driverId, trx);
    const updatePayload = { status };

    if (status === "In Progress") {
      await validateActorsAndOverlap(
        {
          vehicleId: trip.vehicleId,
          driverId: trip.driverId,
          scheduledDeparture: trip.scheduledDeparture,
          scheduledArrival: trip.scheduledArrival,
          targetStatus: "In Progress",
          excludeTripId: id,
        },
        trx
      );

      updatePayload.actual_departure = new Date().toISOString();
      await vehicleRepo.update(trip.vehicleId, { status: "On Trip" }, trx);
      await driverRepo.update(trip.driverId, { status: "On Trip" }, trx);

      const startPos = interpolatePolyline(trip.routePolyline, 4);
      await locationRepo.recordLocation(
        {
          vehicleId: trip.vehicleId,
          tripId: trip.id,
          latitude: startPos.lat,
          longitude: startPos.lng,
          speedKmh: 56,
          heading: startPos.heading,
          isSimulated: true,
          progressPct: 4,
        },
        trx
      );
    }

    if (status === "Completed") {
      const now = new Date();
      updatePayload.actual_arrival = now.toISOString();
      const distance =
        actualDistanceKm != null
          ? Number(actualDistanceKm)
          : Number(trip.estimatedDistanceKm || 0);
      const startedAt = trip.actualDeparture
        ? new Date(trip.actualDeparture)
        : new Date(trip.scheduledDeparture);
      const computedDuration = Math.max(
        15,
        Math.round((now.getTime() - startedAt.getTime()) / 60000)
      );

      updatePayload.actual_distance_km = distance;
      updatePayload.actual_duration_min =
        actualDurationMin != null ? Number(actualDurationMin) : computedDuration;

      await vehicleRepo.update(
        trip.vehicleId,
        {
          status: vehicle.status === "On Trip" ? "Available" : vehicle.status,
          currentOdometerKm: Number(vehicle.currentOdometerKm || 0) + distance,
        },
        trx
      );

      if (driver.status === "On Trip") {
        await driverRepo.update(trip.driverId, { status: "Available" }, trx);
      }

      if (trip.destCoords) {
        await locationRepo.recordLocation(
          {
            vehicleId: trip.vehicleId,
            tripId: trip.id,
            latitude: trip.destCoords[0],
            longitude: trip.destCoords[1],
            speedKmh: 0,
            heading: 0,
            isSimulated: true,
            progressPct: 100,
          },
          trx
        );
      }
    }

    if (status === "Cancelled") {
      if (trip.status === "In Progress") {
        if (vehicle.status === "On Trip") {
          await vehicleRepo.update(trip.vehicleId, { status: "Available" }, trx);
        }
        if (driver.status === "On Trip") {
          await driverRepo.update(trip.driverId, { status: "Available" }, trx);
        }
      }
    }

    const updated = await tripRepo.update(id, updatePayload, trx);

    await activityRepo.logActivity(
      {
        entityType: "trip",
        entityId: id,
        action: `TRIP_${status.toUpperCase().replace(/\s+/g, "_")}`,
        summary: `Trip ${trip.tripCode} marked ${status}`,
      },
      trx
    );

    return updated;
  });
}

async function deleteTrip(id) {
  const db = getDb();
  return db.transaction(async (trx) => {
    const trip = await tripRepo.findById(id, trx);
    if (!trip) throw new AppError("Trip not found", 404);

    if (trip.status === "In Progress") {
      throw new AppError(
        "Cannot delete an In Progress trip. Complete or cancel it first.",
        409
      );
    }

    await tripRepo.remove(id, trx);

    await activityRepo.logActivity(
      {
        entityType: "trip",
        entityId: id,
        action: "TRIP_DELETED",
        summary: `Deleted trip ${trip.tripCode}`,
      },
      trx
    );

    return { deletedId: id };
  });
}

module.exports = {
  listTrips,
  getTripById,
  createTrip,
  updateTrip,
  transitionTripStatus,
  deleteTrip,
};
