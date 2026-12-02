const { getDb } = require("../config/database");

async function getReports() {
  const db = getDb();

  const [vehicles, drivers, trips, maintenance] = await Promise.all([
    db("vehicles").select("*"),
    db("drivers").select("*"),
    db("trips").select("*"),
    db("maintenance_records").select("*"),
  ]);

  // 1. Vehicle status distribution
  const statusMap = { Available: 0, "On Trip": 0, Maintenance: 0, Inactive: 0 };
  const typeMap = {};
  for (const v of vehicles) {
    statusMap[v.status] = (statusMap[v.status] || 0) + 1;
    typeMap[v.vehicle_type] = (typeMap[v.vehicle_type] || 0) + 1;
  }

  // 2. Trip completion statistics
  const tripStatusMap = { Scheduled: 0, "In Progress": 0, Completed: 0, Cancelled: 0 };
  let totalCompletedDistance = 0;
  let totalCompletedDurationMin = 0;

  for (const t of trips) {
    tripStatusMap[t.status] = (tripStatusMap[t.status] || 0) + 1;
    if (t.status === "Completed") {
      totalCompletedDistance += Number(t.actual_distance_km || t.estimated_distance_km || 0);
      totalCompletedDurationMin += Number(t.actual_duration_min || 0);
    }
  }

  const finishedTrips = tripStatusMap.Completed + tripStatusMap.Cancelled;
  const completionRatePct =
    finishedTrips > 0
      ? Math.round((tripStatusMap.Completed / finishedTrips) * 100)
      : 0;

  // 3. Per-vehicle utilization & distance travelled
  const vehicleUtilization = vehicles.map((v) => {
    const vTrips = trips.filter((t) => t.vehicle_id === v.id);
    const completed = vTrips.filter((t) => t.status === "Completed");
    const active = vTrips.filter(
      (t) => t.status === "In Progress" || t.status === "Scheduled"
    );
    const distanceKm = completed.reduce(
      (sum, t) => sum + Number(t.actual_distance_km || t.estimated_distance_km || 0),
      0
    );
    const maintCost = maintenance
      .filter((m) => m.vehicle_id === v.id)
      .reduce((sum, m) => sum + Number(m.cost || 0), 0);

    const utilizationPct =
      v.status === "Inactive"
        ? 0
        : Math.min(100, completed.length * 25 + active.length * 30);

    return {
      id: v.id,
      registrationNumber: v.registration_number,
      name: v.name,
      vehicleType: v.vehicle_type,
      status: v.status,
      odometerKm: Number(v.current_odometer_km || 0),
      totalTrips: vTrips.length,
      completedTrips: completed.length,
      distanceTravelledKm: Math.round(distanceKm),
      maintenanceCost: Math.round(maintCost),
      utilizationPct,
    };
  });

  // 4. Maintenance expenses (total, by type, by month)
  const expenseByTypeMap = {};
  const expenseByMonthMap = {};
  let totalMaintenanceSpend = 0;

  for (const m of maintenance) {
    const cost = Number(m.cost || 0);
    totalMaintenanceSpend += cost;
    expenseByTypeMap[m.maintenance_type] =
      (expenseByTypeMap[m.maintenance_type] || 0) + cost;
    const monthKey = String(m.service_date || "").slice(0, 7) || "Unknown";
    expenseByMonthMap[monthKey] = (expenseByMonthMap[monthKey] || 0) + cost;
  }

  const expenseByType = Object.entries(expenseByTypeMap)
    .map(([type, cost]) => ({ type, cost: Math.round(cost) }))
    .sort((a, b) => b.cost - a.cost);

  const expenseByMonth = Object.entries(expenseByMonthMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, cost]) => ({ month, cost: Math.round(cost) }));

  // 5. Driver trip statistics
  const driverStats = drivers.map((d) => {
    const dTrips = trips.filter((t) => t.driver_id === d.id);
    const completed = dTrips.filter((t) => t.status === "Completed");
    const active = dTrips.filter(
      (t) => t.status === "In Progress" || t.status === "Scheduled"
    );
    const distanceKm = completed.reduce(
      (sum, t) => sum + Number(t.actual_distance_km || t.estimated_distance_km || 0),
      0
    );

    return {
      id: d.id,
      name: d.name,
      status: d.status,
      experienceYears: Number(d.experience_years || 0),
      totalTrips: dTrips.length,
      completedTrips: completed.length,
      activeTrips: active.length,
      distanceTravelledKm: Math.round(distanceKm),
    };
  });

  return {
    summary: {
      totalDistanceTravelledKm: Math.round(totalCompletedDistance),
      averageTripDistanceKm:
        tripStatusMap.Completed > 0
          ? Math.round(totalCompletedDistance / tripStatusMap.Completed)
          : 0,
      averageTripDurationMin:
        tripStatusMap.Completed > 0
          ? Math.round(totalCompletedDurationMin / tripStatusMap.Completed)
          : 0,
      tripCompletionRatePct: completionRatePct,
      totalMaintenanceSpend: Math.round(totalMaintenanceSpend),
      averageMaintenanceCost:
        maintenance.length > 0
          ? Math.round(totalMaintenanceSpend / maintenance.length)
          : 0,
    },
    vehicleStatusDistribution: Object.entries(statusMap).map(([status, count]) => ({
      status,
      count,
    })),
    vehicleTypeDistribution: Object.entries(typeMap).map(([type, count]) => ({
      type,
      count,
    })),
    tripCompletionStats: Object.entries(tripStatusMap).map(([status, count]) => ({
      status,
      count,
    })),
    vehicleUtilization,
    maintenanceExpenses: {
      totalSpend: Math.round(totalMaintenanceSpend),
      recordCount: maintenance.length,
      byType: expenseByType,
      byMonth: expenseByMonth,
    },
    driverTripStats: driverStats.sort((a, b) => b.distanceTravelledKm - a.distanceTravelledKm),
  };
}

module.exports = {
  getReports,
};
