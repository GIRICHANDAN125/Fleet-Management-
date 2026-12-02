const authService = require("../services/authService");
const AppError = require("../utils/AppError");

async function login(req, res, next) {
  try {
    const result = await authService.login(req.body);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

function disabledPublicRegister(req, res, next) {
  return next(
    new AppError(
      "Public registration is disabled. Submit a service or access inquiry for administrator review.",
      403
    )
  );
}

async function createUserByAdmin(req, res, next) {
  try {
    const result = await authService.createUserByAdmin({
      ...req.body,
      adminUser: req.user,
    });
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

function getMe(req, res) {
  res.json({ success: true, data: { user: req.user } });
}

async function getAccountOverview(req, res, next) {
  try {
    const overview = await authService.getAuthenticatedOverview(req.user);
    res.json({ success: true, data: overview });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  login,
  disabledPublicRegister,
  createUserByAdmin,
  getMe,
  getAccountOverview,
};
