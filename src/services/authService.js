const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const env = require("../config/env");
const { getDb } = require("../config/database");
const userRepo = require("../repositories/userRepo");
const activityRepo = require("../repositories/activityRepo");
const AppError = require("../utils/AppError");

function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

async function login({ email, password }) {
  const userRow = await userRepo.findByEmail(email);
  if (!userRow) {
    throw new AppError("Invalid email or password", 401);
  }

  const valid = await bcrypt.compare(password, userRow.password_hash);
  if (!valid) {
    throw new AppError("Invalid email or password", 401);
  }

  const safeUser = userRepo.mapSafeUser(userRow);
  const token = signToken(safeUser);

  await activityRepo.logActivity({
    entityType: "auth",
    entityId: safeUser.id,
    action: "USER_LOGIN",
    summary: `Operator ${safeUser.email} signed in`,
  });

  return { user: safeUser, token };
}

async function createUserByAdmin({ name, email, password, role = "operator", adminUser }) {
  const existing = await userRepo.findByEmail(email);
  if (existing) {
    throw new AppError("An account with this email already exists", 409);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await userRepo.create({
    name,
    email,
    passwordHash,
    role,
  });

  await activityRepo.logActivity({
    entityType: "auth",
    entityId: user.id,
    action: "USER_PROVISIONED",
    summary: `Account ${user.email} (${user.role}) created by admin ${adminUser.email}`,
  });

  return { user };
}

async function getAuthenticatedOverview(user) {
  const db = getDb();
  const [recentActivity, vehicleCountRow, tripCountRow] = await Promise.all([
    activityRepo.getRecent(15, db),
    db("vehicles").count("id as count").first(),
    db("trips").where("status", "In Progress").count("id as count").first(),
  ]);

  return {
    user,
    accessMode: "authenticated",
    workspaceSummary: {
      totalVehicles: Number(vehicleCountRow?.count || 0),
      activeDispatches: Number(tripCountRow?.count || 0),
    },
    recentActivity,
  };
}

module.exports = {
  login,
  createUserByAdmin,
  getAuthenticatedOverview,
};
