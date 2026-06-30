const { AppError } = require('../utils/appError');
const ResponseFormatter = require('../utils/response');
const logger = require('../utils/logger');

const errorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  
  // Log all errors
  logger.error(`[${req.method}] ${req.originalUrl} - Status: ${statusCode} - Message: ${message}`, {
    stack: err.stack,
    errors: err.errors
  });

  // Check if it's development environment
  if (process.env.NODE_ENV === 'development') {
    return res.status(statusCode).json({
      success: false,
      message: message,
      errors: err.errors || [],
      stack: err.stack
    });
  }

  // In production, handle operational vs programming errors
  if (err.isOperational) {
    return ResponseFormatter.error(res, message, err.errors || [], statusCode);
  }

  // Non-operational errors (e.g. database connection down, coding bugs)
  return ResponseFormatter.error(res, 'Something went wrong on the server', [], 500);
};

module.exports = errorHandler;
