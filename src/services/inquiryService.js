const { getDb } = require("../config/database");
const inquiryRepo = require("../repositories/inquiryRepo");
const activityRepo = require("../repositories/activityRepo");
const AppError = require("../utils/AppError");

async function submitInquiry(data) {
  const db = getDb();
  const created = await inquiryRepo.create(data, db);

  await activityRepo.logActivity(
    {
      entityType: "inquiry",
      entityId: created.id,
      action: "INQUIRY_SUBMITTED",
      summary: `Service inquiry #${created.id} received (${created.interest})`,
    },
    db
  );

  // Do NOT echo submitted personal details back publicly
  return {
    id: created.id,
    status: created.status,
    submittedAt: created.createdAt,
    emailNotificationConfigured: false,
  };
}

async function listInquiries(filters) {
  return inquiryRepo.findAll(filters);
}

async function reviewInquiry(id, { status, adminUser }) {
  const existing = await inquiryRepo.findById(id);
  if (!existing) {
    throw new AppError("Inquiry not found", 404);
  }

  const updated = await inquiryRepo.updateStatus(id, {
    status,
    reviewedByUserId: adminUser.id,
  });

  await activityRepo.logActivity({
    entityType: "inquiry",
    entityId: id,
    action: "INQUIRY_REVIEWED",
    summary: `Inquiry #${id} marked ${status} by ${adminUser.email}`,
  });

  return updated;
}

module.exports = {
  submitInquiry,
  listInquiries,
  reviewInquiry,
};
