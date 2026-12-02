const vehicleService = require("../services/vehicleService");

async function listVehicles(req, res, next) {
  try {
    const result = await vehicleService.listVehicles(req.query);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function getVehicle(req, res, next) {
  try {
    const vehicle = await vehicleService.getVehicleDetails(req.params.id);
    res.json({ success: true, data: vehicle });
  } catch (err) {
    next(err);
  }
}

async function createVehicle(req, res, next) {
  try {
    const vehicle = await vehicleService.createVehicle(req.body);
    res.status(201).json({ success: true, data: vehicle });
  } catch (err) {
    next(err);
  }
}

async function updateVehicle(req, res, next) {
  try {
    const vehicle = await vehicleService.updateVehicle(req.params.id, req.body);
    res.json({ success: true, data: vehicle });
  } catch (err) {
    next(err);
  }
}

async function deleteVehicle(req, res, next) {
  try {
    const result = await vehicleService.deleteVehicle(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listVehicles,
  getVehicle,
  createVehicle,
  updateVehicle,
  deleteVehicle,
};
