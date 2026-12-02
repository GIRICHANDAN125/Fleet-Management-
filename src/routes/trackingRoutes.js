const express = require("express");
const controller = require("../controllers/trackingController");
const { validateBody, validateIdParam } = require("../middlewares/validate");
const { simulationToggleSchema } = require("../validators/schemas");

const router = express.Router();

router.get("/", controller.getTrackingSnapshot);
router.get(
  "/vehicles/:vehicleId/history",
  validateIdParam("vehicleId"),
  controller.getVehicleHistory
);
router.get("/simulate/status", controller.getSimulationStatus);
router.post("/simulate/step", controller.stepSimulation);
router.post(
  "/simulate/toggle",
  validateBody(simulationToggleSchema),
  controller.toggleSimulation
);

module.exports = router;
