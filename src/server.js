const http = require("http");
const { Server } = require("socket.io");
const env = require("./config/env");
const { corsOriginValidator } = require("./config/cors");
const createApp = require("./app");
const { ensureDatabaseReady } = require("./services/seedService");
const { closeDb } = require("./config/database");
const simulationManager = require("./simulators/simulationManager");
const logger = require("./utils/logger");

async function bootstrap() {
  await ensureDatabaseReady({
    autoMigrate: env.autoMigrate,
    autoSeedIfEmpty: env.autoSeedIfEmpty,
  });

  const app = createApp();
  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: corsOriginValidator,
      methods: ["GET", "POST"],
    },
  });

  simulationManager.attachSocket(io);
  if (env.simulationAutoStart) {
    simulationManager.start();
  }

  server.listen(env.port, () => {
    logger.info(`Fleet Management API running on http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    logger.info("Shutting down Fleet Management API...");
    simulationManager.pause();
    await closeDb();
    server.close(() => process.exit(0));
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  logger.error("Failed to start server", { error: err.message, stack: err.stack });
  process.exit(1);
});
