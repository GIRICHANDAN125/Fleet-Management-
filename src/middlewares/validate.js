const AppError = require("../utils/AppError");

function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      }));
      return next(
        new AppError(
          details[0]?.message || "Validation failed",
          400,
          details
        )
      );
    }
    req.body = parsed.data;
    return next();
  };
}

function validateIdParam(paramName = "id") {
  return (req, res, next) => {
    const num = Number(req.params[paramName]);
    if (!Number.isInteger(num) || num <= 0) {
      return next(new AppError(`Invalid ${paramName} parameter`, 400));
    }
    req.params[paramName] = num;
    return next();
  };
}

module.exports = {
  validateBody,
  validateIdParam,
};
