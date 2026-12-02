const express = require("express");
const controller = require("../controllers/inquiryController");
const { validateBody, validateIdParam } = require("../middlewares/validate");
const {
  inquiryCreateSchema,
  inquiryStatusSchema,
} = require("../validators/schemas");
const { requireAuth, requireRole } = require("../middlewares/authMiddleware");
const { createRateLimiter } = require("../middlewares/rateLimiter");

const inquirySubmitLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: "Too many inquiry submissions. Please wait a few minutes before trying again.",
});

const router = express.Router();

// Public submission (rate-limited, validated, sanitized; returns receipt only)
router.post(
  "/",
  inquirySubmitLimiter,
  validateBody(inquiryCreateSchema),
  controller.submitInquiry
);

// Private admin-only inquiry management
router.get("/", requireAuth, requireRole("admin"), controller.listInquiries);
router.patch(
  "/:id/status",
  requireAuth,
  requireRole("admin"),
  validateIdParam("id"),
  validateBody(inquiryStatusSchema),
  controller.reviewInquiry
);

router.inquirySubmitLimiter = inquirySubmitLimiter;

module.exports = router;
