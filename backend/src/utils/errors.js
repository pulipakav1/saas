// src/utils/errors.js
const logger = require('./logger');

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
  }
}

function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';

  if (statusCode >= 500) {
    logger.error({ err, tenantId: req.tenantId }, err.message);
  }

  res.status(statusCode).json({
    error: {
      code,
      message: statusCode < 500 ? err.message : 'An unexpected error occurred',
      ...(process.env.NODE_ENV !== 'production' && statusCode >= 500
        ? { stack: err.stack }
        : {}),
    },
  });
}

module.exports = { AppError, errorHandler };
