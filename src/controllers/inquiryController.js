const inquiryService = require("../services/inquiryService");

async function submitInquiry(req, res, next) {
  try {
    const result = await inquiryService.submitInquiry(req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function listInquiries(req, res, next) {
  try {
    const result = await inquiryService.listInquiries(req.query);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function reviewInquiry(req, res, next) {
  try {
    const updated = await inquiryService.reviewInquiry(req.params.id, {
      status: req.body.status,
      adminUser: req.user,
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  submitInquiry,
  listInquiries,
  reviewInquiry,
};
