const express = require("express");
const controller = require("../controllers/tripController");
const { validateBody, validateIdParam } = require("../middlewares/validate");
const {
  tripCreateSchema,
  tripUpdateSchema,
  tripStatusSchema,
} = require("../validators/schemas");

const router = express.Router();

router.get("/", controller.listTrips);
router.get("/:id", validateIdParam("id"), controller.getTrip);
router.post("/", validateBody(tripCreateSchema), controller.createTrip);
router.put("/:id", validateIdParam("id"), validateBody(tripUpdateSchema), controller.updateTrip);
router.patch("/:id/status", validateIdParam("id"), validateBody(tripStatusSchema), controller.changeTripStatus);
router.delete("/:id", validateIdParam("id"), controller.deleteTrip);

module.exports = router;
