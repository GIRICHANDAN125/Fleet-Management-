const tripService = require("../services/tripService");

async function listTrips(req, res, next) {
  try {
    const result = await tripService.listTrips(req.query);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function getTrip(req, res, next) {
  try {
    const trip = await tripService.getTripById(req.params.id);
    res.json({ success: true, data: trip });
  } catch (err) {
    next(err);
  }
}

async function createTrip(req, res, next) {
  try {
    const trip = await tripService.createTrip(req.body);
    res.status(201).json({ success: true, data: trip });
  } catch (err) {
    next(err);
  }
}

async function updateTrip(req, res, next) {
  try {
    const trip = await tripService.updateTrip(req.params.id, req.body);
    res.json({ success: true, data: trip });
  } catch (err) {
    next(err);
  }
}

async function changeTripStatus(req, res, next) {
  try {
    const trip = await tripService.transitionTripStatus(req.params.id, req.body);
    res.json({ success: true, data: trip });
  } catch (err) {
    next(err);
  }
}

async function deleteTrip(req, res, next) {
  try {
    const result = await tripService.deleteTrip(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listTrips,
  getTrip,
  createTrip,
  updateTrip,
  changeTripStatus,
  deleteTrip,
};
