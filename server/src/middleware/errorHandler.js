import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';

/**
 * Central error handler returning a consistent JSON error envelope:
 * { error: { code, message, details? } }
 */
export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
  }

  // Mongoose duplicate key error
  if (err && err.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    return res.status(409).json({
      error: {
        code: 'DUPLICATE_RESOURCE',
        message: `Duplicate value for ${fields.join(', ') || 'unique field'}`,
      },
    });
  }

  // Mongoose validation error
  if (err && err.name === 'ValidationError') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: err.message,
      },
    });
  }

  // Mongoose CastError (invalid ObjectId)
  if (err && err.name === 'CastError') {
    return res.status(400).json({
      error: {
        code: 'INVALID_ID',
        message: `Invalid identifier for ${err.path}`,
      },
    });
  }

  if (env.nodeEnv !== 'test') {
    console.error('[UnhandledError]', err);
  }

  return res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
    },
  });
}
