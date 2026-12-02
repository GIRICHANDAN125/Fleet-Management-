const express = require("express");
const controller = require("../controllers/vehicleController");
const { validateBody, validateIdParam } = require("../middlewares/validate");
const { vehicleCreateSchema, vehicleUpdateSchema } = require("../validators/schemas");

const router = express.Router();

router.get("/", controller.listVehicles);
router.get("/:id", validateIdParam("id"), controller.getVehicle);
router.post("/", validateBody(vehicleCreateSchema), controller.createVehicle);
router.put("/:id", validateIdParam("id"), validateBody(vehicleUpdateSchema), controller.updateVehicle);
router.delete("/:id", validateIdParam("id"), controller.deleteVehicle);

module.exports = router;
