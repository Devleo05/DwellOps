import AppError from './AppError.js';

export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  maxRequests = 20,
  skipInTest = true,
} = {}) {
  const buckets = new Map();

  return function rateLimit(req, _res, next) {
    if (skipInTest && process.env.NODE_ENV === 'test') {
      return next();
    }

    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const entry = buckets.get(key);

    if (!entry || entry.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      if (buckets.size > 500) {
        for (const [k, v] of buckets.entries()) {
          if (v.resetAt <= now) buckets.delete(k);
        }
      }
      return next();
    }

    if (entry.count >= maxRequests) {
      return next(
        new AppError(
          429,
          'RATE_LIMITED',
          'Too many authentication attempts; please try again later'
        )
      );
    }

    entry.count += 1;
    return next();
  };
}
