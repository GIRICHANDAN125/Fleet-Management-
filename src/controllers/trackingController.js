const trackingService = require("../services/trackingService");
const simulationManager = require("../simulators/simulationManager");

async function getTrackingSnapshot(req, res, next) {
  try {
    const data = await trackingService.getFleetTrackingSnapshot(
      simulationManager.getStatus()
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function getVehicleHistory(req, res, next) {
  try {
    const data = await trackingService.getVehicleLocationHistory(
      req.params.vehicleId,
      Number(req.query.limit || 100)
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function stepSimulation(req, res, next) {
  try {
    const result = await simulationManager.step();
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

function toggleSimulation(req, res, next) {
  try {
    const status = simulationManager.setRunning(req.body.running);
    res.json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
}

function getSimulationStatus(req, res) {
  res.json({ success: true, data: simulationManager.getStatus() });
}

module.exports = {
  getTrackingSnapshot,
  getVehicleHistory,
  stepSimulation,
  toggleSimulation,
  getSimulationStatus,
};
