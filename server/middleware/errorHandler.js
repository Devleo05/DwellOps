import AppError from './AppError.js';

export function notFoundHandler(req, _res, next) {
  next(
    new AppError(
      404,
      'NOT_FOUND',
      `Route not found: ${req.method} ${req.originalUrl}`
    )
  );
}

function normalizeError(err) {
  if (err instanceof AppError) {
    return err;
  }

  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return new AppError(400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err.name === 'CastError') {
    return new AppError(400, 'INVALID_ID', `Invalid value for ${err.path}`, [
      { field: err.path, message: 'Invalid identifier format' },
    ]);
  }

  if (err.code === 11000) {
    const fields = Object.keys(err.keyValue || {});
    const details = fields.map((field) => ({
      field,
      message: `${field} already exists`,
    }));
    return new AppError(409, 'CONFLICT', 'Duplicate value error', details);
  }

  if (err.type === 'entity.parse.failed') {
    return new AppError(400, 'INVALID_JSON', 'Malformed JSON payload');
  }

  return new AppError(500, 'INTERNAL_ERROR', 'Internal server error');
}

export function errorHandler(err, _req, res, _next) {
  const normalized = normalizeError(err);

  if (normalized.statusCode >= 500 && process.env.NODE_ENV !== 'test') {
    console.error(err);
  }

  res.status(normalized.statusCode).json({
    error: {
      code: normalized.code,
      message: normalized.message,
      details: normalized.details,
    },
  });
}
