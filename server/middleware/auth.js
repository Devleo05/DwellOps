import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/env.js';
import { findAuthUserById } from '../services/auth.service.js';
import AppError from './AppError.js';

export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token required');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token required');
    }

    const secret = getJwtSecret();
    if (!secret) {
      throw new AppError(500, 'CONFIG_ERROR', 'JWT_SECRET is not configured');
    }

    let payload;
    try {
      payload = jwt.verify(token, secret);
    } catch {
      throw new AppError(
        401,
        'INVALID_TOKEN',
        'Invalid or expired authentication token'
      );
    }

    const user = await findAuthUserById(payload.sub);
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'User account no longer exists');
    }

    req.user = user;

    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(
        new AppError(401, 'UNAUTHORIZED', 'Authentication required')
      );
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          403,
          'FORBIDDEN',
          'You do not have permission to perform this action'
        )
      );
    }

    return next();
  };
}
