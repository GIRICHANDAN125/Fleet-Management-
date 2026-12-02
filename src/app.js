const express = require("express");
const cors = require("cors");
const env = require("./config/env");
const { corsOriginValidator } = require("./config/cors");
const requestLogger = require("./middlewares/requestLogger");
const { errorHandler, notFoundHandler } = require("./middlewares/errorHandler");

const vehicleRoutes = require("./routes/vehicleRoutes");
const driverRoutes = require("./routes/driverRoutes");
const tripRoutes = require("./routes/tripRoutes");
const maintenanceRoutes = require("./routes/maintenanceRoutes");
const trackingRoutes = require("./routes/trackingRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const authRoutes = require("./routes/authRoutes");
const inquiryRoutes = require("./routes/inquiryRoutes");

function createApp() {
  const app = express();
  app.set("trust proxy", 1);

  app.use(
    cors({
      origin: corsOriginValidator,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );

  app.use(express.json({ limit: "1mb" }));
  app.use(requestLogger);

  app.get("/api/health", (req, res) => {
    res.json({
      success: true,
      data: {
        status: "ok",
        service: "fleet-management-api",
        dbClient: env.dbClient,
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/inquiries", inquiryRoutes);
  app.use("/api/vehicles", vehicleRoutes);
  app.use("/api/drivers", driverRoutes);
  app.use("/api/trips", tripRoutes);
  app.use("/api/maintenance", maintenanceRoutes);
  app.use("/api/tracking", trackingRoutes);
  app.use("/api", analyticsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
