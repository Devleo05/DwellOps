import express from 'express';
import request from 'supertest';
import { errorHandler } from '../middleware/errorHandler.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

function createTestApp(options) {
  const app = express();

  app.use(createRateLimiter(options));
  app.get('/', (_req, res) => res.sendStatus(200));
  app.use(errorHandler);

  return app;
}

describe('Authentication rate limiter', () => {
  it('allows requests up to maxRequests', async () => {
    const app = createTestApp({ maxRequests: 2, skipInTest: false });

    expect((await request(app).get('/')).status).toBe(200);
    expect((await request(app).get('/')).status).toBe(200);
  });

  it('returns a RATE_LIMITED error when maxRequests is exceeded', async () => {
    const app = createTestApp({ maxRequests: 1, skipInTest: false });

    expect((await request(app).get('/')).status).toBe(200);
    const response = await request(app).get('/');

    expect(response.status).toBe(429);
    expect(response.body.error).toMatchObject({
      code: 'RATE_LIMITED',
      message: expect.any(String),
      details: [],
    });
  });

  it('allows requests again after the rate-limit window expires', async () => {
    const app = createTestApp({
      maxRequests: 1,
      windowMs: 100,
      skipInTest: false,
    });

    expect((await request(app).get('/')).status).toBe(200);
    expect((await request(app).get('/')).status).toBe(429);
    await new Promise((resolve) => setTimeout(resolve, 120));

    expect((await request(app).get('/')).status).toBe(200);
  });

  it('skips limiting in test by default', async () => {
    const app = createTestApp({ maxRequests: 1 });

    expect((await request(app).get('/')).status).toBe(200);
    expect((await request(app).get('/')).status).toBe(200);
  });
});
