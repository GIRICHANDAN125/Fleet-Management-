const express = require("express");
const controller = require("../controllers/driverController");
const { validateBody, validateIdParam } = require("../middlewares/validate");
const { driverCreateSchema, driverUpdateSchema } = require("../validators/schemas");

const router = express.Router();

router.get("/", controller.listDrivers);
router.get("/:id", validateIdParam("id"), controller.getDriver);
router.post("/", validateBody(driverCreateSchema), controller.createDriver);
router.put("/:id", validateIdParam("id"), validateBody(driverUpdateSchema), controller.updateDriver);
router.delete("/:id", validateIdParam("id"), controller.deleteDriver);

module.exports = router;
