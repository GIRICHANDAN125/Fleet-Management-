const { getDb } = require("../config/database");
const activityRepo = require("../repositories/activityRepo");

async function getDashboardStats() {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const next30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const [
    vehicleStatusRows,
    driverStatusRows,
    tripStatusRows,
    vehiclesForService,
    recentTrips,
    recentActivity,
    maintenanceCostRow,
  ] = await Promise.all([
    db("vehicles").select("status").count("id as count").groupBy("status"),
    db("drivers").select("status").count("id as count").groupBy("status"),
    db("trips").select("status").count("id as count").groupBy("status"),
    db("vehicles")
      .whereNotNull("next_service_date")
      .select(
        "id",
        "registration_number as registrationNumber",
        "name",
        "vehicle_type as vehicleType",
        "status",
        "next_service_date as nextServiceDate"
      )
      .orderBy("next_service_date", "asc"),
    db("trips as t")
      .join("vehicles as v", "t.vehicle_id", "v.id")
      .join("drivers as d", "t.driver_id", "d.id")
      .select(
        "t.id",
        "t.trip_code as tripCode",
        "t.source",
        "t.destination",
        "t.status",
        "t.scheduled_departure as scheduledDeparture",
        "t.estimated_distance_km as estimatedDistanceKm",
        "v.registration_number as vehicleRegistration",
        "d.name as driverName"
      )
      .orderBy("t.scheduled_departure", "desc")
      .limit(6),
    activityRepo.getRecent(10, db, { excludeTypes: ["inquiry", "auth"] }),
    db("maintenance_records").sum("cost as totalCost").first(),
  ]);

  const vCounts = { Available: 0, "On Trip": 0, Maintenance: 0, Inactive: 0 };
  for (const r of vehicleStatusRows) {
    vCounts[r.status] = Number(r.count);
  }
  const totalVehicles = Object.values(vCounts).reduce((a, b) => a + b, 0);
  const operationalVehicles = totalVehicles - vCounts.Inactive;
  const activeVehicles = vCounts.Available + vCounts["On Trip"];
  const fleetUtilizationPct =
    operationalVehicles > 0
      ? Math.round((vCounts["On Trip"] / operationalVehicles) * 100)
      : 0;

  const dCounts = { Available: 0, "On Trip": 0, "Off Duty": 0 };
  for (const r of driverStatusRows) {
    dCounts[r.status] = Number(r.count);
  }
  const totalDrivers = Object.values(dCounts).reduce((a, b) => a + b, 0);

  const tCounts = { Scheduled: 0, "In Progress": 0, Completed: 0, Cancelled: 0 };
  for (const r of tripStatusRows) {
    tCounts[r.status] = Number(r.count);
  }
  const totalTrips = Object.values(tCounts).reduce((a, b) => a + b, 0);

  const overdueMaintenance = vehiclesForService.filter(
    (v) => v.nextServiceDate < today
  );
  const upcomingMaintenance = vehiclesForService.filter(
    (v) => v.nextServiceDate >= today && v.nextServiceDate <= next30
  );

  return {
    kpis: {
      totalVehicles,
      activeVehicles,
      availableVehicles: vCounts.Available,
      onTripVehicles: vCounts["On Trip"],
      maintenanceVehicles: vCounts.Maintenance,
      inactiveVehicles: vCounts.Inactive,
      totalDrivers,
      availableDrivers: dCounts.Available,
      totalTrips,
      activeTrips: tCounts["In Progress"],
      scheduledTrips: tCounts.Scheduled,
      completedTrips: tCounts.Completed,
      upcomingMaintenanceCount: upcomingMaintenance.length,
      overdueMaintenanceCount: overdueMaintenance.length,
      fleetUtilizationPct,
      totalMaintenanceSpend: Number(maintenanceCostRow?.totalCost || 0),
    },
    charts: {
      vehicleStatusDistribution: Object.entries(vCounts).map(([status, count]) => ({
        status,
        count,
      })),
      tripStatusDistribution: Object.entries(tCounts).map(([status, count]) => ({
        status,
        count,
      })),
    },
    serviceAlerts: [
      ...overdueMaintenance.map((v) => ({ ...v, alertType: "Overdue" })),
      ...upcomingMaintenance.map((v) => ({ ...v, alertType: "Upcoming" })),
    ].slice(0, 6),
    recentTrips,
    recentActivity,
  };
}

module.exports = {
  getDashboardStats,
};
