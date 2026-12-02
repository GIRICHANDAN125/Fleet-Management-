const driverService = require("../services/driverService");

async function listDrivers(req, res, next) {
  try {
    const result = await driverService.listDrivers(req.query);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function getDriver(req, res, next) {
  try {
    const driver = await driverService.getDriverDetails(req.params.id);
    res.json({ success: true, data: driver });
  } catch (err) {
    next(err);
  }
}

async function createDriver(req, res, next) {
  try {
    const driver = await driverService.createDriver(req.body);
    res.status(201).json({ success: true, data: driver });
  } catch (err) {
    next(err);
  }
}

async function updateDriver(req, res, next) {
  try {
    const driver = await driverService.updateDriver(req.params.id, req.body);
    res.json({ success: true, data: driver });
  } catch (err) {
    next(err);
  }
}

async function deleteDriver(req, res, next) {
  try {
    const result = await driverService.deleteDriver(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listDrivers,
  getDriver,
  createDriver,
  updateDriver,
  deleteDriver,
};
