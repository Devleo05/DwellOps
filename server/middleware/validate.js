import { validationResult } from 'express-validator';
import AppError from './AppError.js';

export function validate(req, _res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) {
    return next();
  }

  const details = result.array().map((err) => ({
    field: err.path || err.param || 'unknown',
    message: err.msg,
  }));

  return next(
    new AppError(400, 'VALIDATION_ERROR', 'Validation failed', details)
  );
}
