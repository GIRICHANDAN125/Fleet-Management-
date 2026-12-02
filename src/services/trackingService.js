const { getDb } = require("../config/database");
const vehicleRepo = require("../repositories/vehicleRepo");
const tripRepo = require("../repositories/tripRepo");
const locationRepo = require("../repositories/locationRepo");
const AppError = require("../utils/AppError");

async function getFleetTrackingSnapshot(simulationStatus) {
  const db = getDb();
  const [vehiclesResult, activeTripsResult, latestLocations] = await Promise.all([
    vehicleRepo.findAll({ limit: 100 }, db),
    tripRepo.findAll({ status: "In Progress", limit: 100 }, db),
    locationRepo.getLatestForAllVehicles(db),
  ]);

  const locationByVehicle = new Map(
    latestLocations.map((loc) => [loc.vehicleId, loc])
  );
  const tripByVehicle = new Map(
    activeTripsResult.items.map((t) => [t.vehicleId, t])
  );

  const vehicles = vehiclesResult.items.map((vehicle) => {
    const location = locationByVehicle.get(vehicle.id) || null;
    const activeTrip = tripByVehicle.get(vehicle.id) || null;
    return {
      ...vehicle,
      location,
      activeTrip,
    };
  });

  return {
    simulation: simulationStatus,
    vehicles,
    activeTripsCount: activeTripsResult.items.length,
  };
}

async function getVehicleLocationHistory(vehicleId, limit = 100) {
  const vehicle = await vehicleRepo.findById(vehicleId);
  if (!vehicle) throw new AppError("Vehicle not found", 404);
  const history = await locationRepo.getHistoryByVehicle(vehicleId, limit);
  return {
    vehicle,
    history,
  };
}

module.exports = {
  getFleetTrackingSnapshot,
  getVehicleLocationHistory,
};
