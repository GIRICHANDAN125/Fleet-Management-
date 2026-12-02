const express = require("express");
const controller = require("../controllers/maintenanceController");
const { validateBody, validateIdParam } = require("../middlewares/validate");
const {
  maintenanceCreateSchema,
  maintenanceUpdateSchema,
} = require("../validators/schemas");

const router = express.Router();

router.get("/", controller.listMaintenance);
router.post("/", validateBody(maintenanceCreateSchema), controller.createMaintenance);
router.put(
  "/:id",
  validateIdParam("id"),
  validateBody(maintenanceUpdateSchema),
  controller.updateMaintenance
);
router.delete("/:id", validateIdParam("id"), controller.deleteMaintenance);

module.exports = router;
