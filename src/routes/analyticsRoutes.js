const express = require("express");
const controller = require("../controllers/analyticsController");

const router = express.Router();

router.get("/dashboard", controller.getDashboard);
router.get("/reports", controller.getReports);
router.post("/demo/reset", controller.resetDemo);

module.exports = router;
