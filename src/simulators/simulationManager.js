const { getDb } = require("../config/database");
const env = require("../config/env");
const tripRepo = require("../repositories/tripRepo");
const locationRepo = require("../repositories/locationRepo");
const { interpolatePolyline } = require("../utils/geo");
const logger = require("../utils/logger");

class SimulationManager {
  constructor() {
    this.timer = null;
    this.running = false;
    this.io = null;
    this.intervalMs = env.simulationIntervalMs;
    this.lastTickAt = null;
  }

  attachSocket(io) {
    this.io = io;
  }

  getStatus() {
    return {
      running: this.running,
      intervalMs: this.intervalMs,
      isSimulated: true,
      lastTickAt: this.lastTickAt,
      description:
        "Backend-controlled GPS simulation moving In Progress vehicles along seeded route corridors",
    };
  }

  start() {
    if (this.running) return this.getStatus();
    this.running = true;
    this.timer = setInterval(() => {
      this.step().catch((err) => {
        logger.error("GPS simulation step failed", { error: err.message });
      });
    }, this.intervalMs);
    logger.info(`GPS simulation engine started (${this.intervalMs}ms interval)`);
    return this.getStatus();
  }

  pause() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
    logger.info("GPS simulation engine paused");
    return this.getStatus();
  }

  setRunning(shouldRun) {
    return shouldRun ? this.start() : this.pause();
  }

  async step() {
    const db = getDb();
    const activeTrips = await tripRepo.findAll(
      { status: "In Progress", limit: 100 },
      db
    );

    const updates = [];
    for (const trip of activeTrips.items) {
      if (!trip.routePolyline || trip.routePolyline.length === 0) continue;

      const latest = await locationRepo.getLatestByVehicle(trip.vehicleId, db);
      const currentProgress = latest ? Number(latest.progressPct || 0) : 0;

      // Advance 4% to 6% per tick; wrap cleanly at 98% back to 4% for continuous live demo
      const stepDelta = 4 + ((trip.id % 3) + 1) * 0.7;
      let nextProgress = Number((currentProgress + stepDelta).toFixed(1));
      if (nextProgress > 98) {
        nextProgress = 4;
      }

      const pos = interpolatePolyline(trip.routePolyline, nextProgress);
      const speedKmh = Math.round(52 + Math.sin(nextProgress * 0.35 + trip.id) * 14);

      const saved = await locationRepo.recordLocation(
        {
          vehicleId: trip.vehicleId,
          tripId: trip.id,
          latitude: pos.lat,
          longitude: pos.lng,
          speedKmh,
          heading: pos.heading,
          isSimulated: true,
          progressPct: nextProgress,
        },
        db
      );

      updates.push(saved);
    }

    this.lastTickAt = new Date().toISOString();

    if (this.io && updates.length > 0) {
      this.io.emit("tracking:update", {
        simulation: this.getStatus(),
        locations: updates,
      });
    }

    return {
      simulation: this.getStatus(),
      updatedCount: updates.length,
      locations: updates,
    };
  }
}

module.exports = new SimulationManager();
