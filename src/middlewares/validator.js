const { validationResult } = require('express-validator');
const { ValidationError } = require('../utils/appError');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    return next();
  }

  const extractedErrors = errors.array().map(err => ({
    field: err.path,
    message: err.msg,
    value: err.value
  }));

  return next(new ValidationError('Validation failed', extractedErrors));
};

module.exports = validate;
