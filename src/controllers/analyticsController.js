const dashboardService = require("../services/dashboardService");
const reportService = require("../services/reportService");
const seedService = require("../services/seedService");
const env = require("../config/env");
const AppError = require("../utils/AppError");

async function getDashboard(req, res, next) {
  try {
    const stats = await dashboardService.getDashboardStats();
    res.json({ success: true, data: stats });
  } catch (err) {
    next(err);
  }
}

async function getReports(req, res, next) {
  try {
    const reports = await reportService.getReports();
    res.json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
}

async function resetDemo(req, res, next) {
  try {
    if (!env.allowDemoReset) {
      throw new AppError(
        "Demo reset via HTTP is disabled in this environment. Use database seed scripts instead.",
        403
      );
    }
    const result = await seedService.resetDemoDatabase();
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboard,
  getReports,
  resetDemo,
};
