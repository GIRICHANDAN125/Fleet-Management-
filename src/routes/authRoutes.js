const express = require("express");
const controller = require("../controllers/authController");
const { validateBody } = require("../middlewares/validate");
const { loginSchema, adminCreateUserSchema } = require("../validators/schemas");
const { requireAuth, requireRole } = require("../middlewares/authMiddleware");

const router = express.Router();

router.post("/login", validateBody(loginSchema), controller.login);

// Public self-registration is explicitly disabled
router.post("/register", controller.disabledPublicRegister);

// Authorized admin-only account provisioning
router.post(
  "/users",
  requireAuth,
  requireRole("admin"),
  validateBody(adminCreateUserSchema),
  controller.createUserByAdmin
);

router.get("/me", requireAuth, controller.getMe);
router.get("/account", requireAuth, controller.getAccountOverview);

module.exports = router;
