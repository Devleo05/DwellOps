import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import AppError from './AppError.js';
import { getJwtSecret } from '../services/auth.service.js';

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

    let payload;
    try {
      payload = jwt.verify(token, getJwtSecret());
    } catch {
      throw new AppError(
        401,
        'INVALID_TOKEN',
        'Invalid or expired authentication token'
      );
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'User account no longer exists');
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };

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
