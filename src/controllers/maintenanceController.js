const maintenanceService = require("../services/maintenanceService");

async function listMaintenance(req, res, next) {
  try {
    const result = await maintenanceService.listMaintenance(req.query);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function createMaintenance(req, res, next) {
  try {
    const record = await maintenanceService.createMaintenance(req.body);
    res.status(201).json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
}

async function updateMaintenance(req, res, next) {
  try {
    const record = await maintenanceService.updateMaintenance(req.params.id, req.body);
    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
}

async function deleteMaintenance(req, res, next) {
  try {
    const result = await maintenanceService.deleteMaintenance(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listMaintenance,
  createMaintenance,
  updateMaintenance,
  deleteMaintenance,
};
